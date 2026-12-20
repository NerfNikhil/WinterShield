import json, os, tempfile, unittest
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
import app, operations as ops


class Portals(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        for cm in (
            patch.dict(os.environ, DB_FILE=t.name + "/local.db"),
            patch.multiple(app, TABLE=None, MODEL=None, KEY=""),
        ):
            cm.start()
            self.addCleanup(cm.stop)
        self.tokens = {}
        for user, (_, _, code) in ops.USERS.items():
            self.tokens[user] = self.hit("", action="login", user=user, code=code)[
                "token"
            ]

    def send(self, who, **d):
        event = {
            "requestContext": {"http": {"method": "POST" if d else "GET"}},
            "rawPath": "/ops",
            "headers": {
                "Content-Type": "application/json",
                "X-Session": self.tokens.get(who, who),
            },
            "body": json.dumps(d),
        }
        result = app.handler(event, None)
        return result["statusCode"], json.loads(result["body"])

    def hit(self, who, expected=200, **d):
        code, body = self.send(who, **d)
        self.assertEqual(code, expected, str(body)[:150])
        return body

    def submit(self, count=12):
        return self.hit(
            "asha",
            action="submit",
            node=11,
            count=count,
            exposed=1,
            priority=1,
            rev="0",
        )

    def approve(self):
        return self.hit(
            "meera", action="approve", id=1, hub=1, rev=self.submit()["rev"]
        )

    def test_access(self):
        self.hit("", 401)
        self.hit("asha", 403, action="approve", id=1)
        self.hit("kabir", 403, action="restock", count=100)
        self.hit(self.tokens["asha"] + "x", 401)
        self.hit("asha", action="logout")
        self.hit("asha", 401)
        with patch("operations.time.time", return_value=3000000000):
            self.hit("meera", 401)

    def test_protected_demo(self):
        with patch.object(app, "KEY", "private-deployment-only"):
            self.assertIsNone(self.hit("", action="accounts")["accounts"][0]["code"])
            self.hit("", 401, action="login", user="meera", code="6139")

    def test_rate_limit(self):
        for _ in range(6):
            self.hit("", 401, action="login", user="asha", code="wrong")
        self.hit("", 429, action="login", user="asha", code="wrong")

    def test_isolation(self):
        result = self.submit()
        for who in ("neel", "kabir"):
            self.assertEqual(self.hit(who)["cases"], [])
            self.assertEqual(self.hit(who)["events"], [])
        self.hit("neel", 403, action="withdraw", rev=result["rev"], id=1)
        self.hit(
            "neel",
            409,
            action="submit",
            node=11,
            count=7,
            priority=1,
            exposed=0,
            rev=result["rev"],
        )
        self.assertEqual(app.read()["rev"], "0")

    def test_reservation(self):
        r = self.approve()
        self.assertEqual(r["stock"][0], 26)
        r = self.hit("meera", action="cancel", id=1, rev=r["rev"])
        self.assertEqual(r["stock"][0], 38)
        self.hit("meera", 409, action="cancel", id=1, rev=r["rev"])

    def test_restock(self):
        r = self.submit(50)
        self.hit("meera", 400, action="approve", id=1, hub=1, rev=r["rev"])
        r = self.hit("meera", action="restock", hub=1, count=12, rev=r["rev"])
        r = self.hit("meera", action="approve", id=1, hub=1, rev=r["rev"])
        self.assertEqual(r["stock"][0], 0)

    def test_concurrent_claim(self):
        r = self.approve()
        with ThreadPoolExecutor(2) as pool:
            results = list(
                pool.map(
                    lambda u: self.send(u, action="claim", rev=r["rev"], id=1)[0],
                    ["kabir", "tara"],
                )
            )
        self.assertEqual(sorted(results), [200, 409])
        self.assertEqual(self.hit("meera")["stock"][0], 26)

    def test_location_consent_and_completion(self):
        r = self.approve()
        r = self.hit("kabir", action="claim", rev=r["rev"], id=1)
        self.hit("tara", 403, action="depart", id=1, rev=r["rev"])
        self.hit("kabir", 409, action="complete", id=1, rev=r["rev"])
        r = self.hit("kabir", action="depart", rev=r["rev"], id=1)
        r = self.hit(
            "kabir", action="locate", id=1, rev=r["rev"], lat=28.67891, lon=77.25555
        )
        self.assertNotIn("position", self.hit("asha")["cases"][0])
        self.assertEqual(self.hit("meera")["cases"][0]["position"]["lat"], 28.679)
        self.assertNotIn("position", ops.read(app, "ws3#case#1"))
        r = self.hit("kabir", action="complete", rev=r["rev"], id=1)
        self.assertNotIn("position", self.hit("meera")["cases"][0])
        self.assertEqual(self.hit("asha")["cases"][0]["status"], "Delivered")
        self.assertEqual(ops.read(app, "ws3#inventory")["stock"][0], 26)
        self.assertEqual(ops.read(app, "ws3#event#6")["message"], "Delivery confirmed")
