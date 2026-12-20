import unittest
from unittest.mock import patch
import json, tempfile, os, app
from field import shifts, local_extract
from planner import seed, plan


class FieldTests(unittest.TestCase):
    def test_hindi_and_conflicts(self):
        self.assertEqual(
            local_extract("यमुना बाजार में बारह लोग बाहर हैं मदद चाहिए"),
            dict(node=11, count=12, exposed=1, priority=1),
        )
        self.assertEqual(local_extract("Timarpur १२ लोग अंदर मदद नहीं")["priority"], 0)
        self.assertIsNone(local_extract("Timarpur 12 or 15")["count"])
        self.assertIsNone(local_extract("Timarpur or Karol Bagh")["node"])

    def test_shift_conservation(self):
        p = plan(seed())
        jobs = shifts(p["routes"])
        self.assertEqual(len(jobs), 10)
        self.assertTrue(all(j["count"] == 10 for j in jobs))
        for idx, route in enumerate(p["routes"]):
            self.assertEqual(
                sum(l["count"] for j in jobs for l in j["legs"] if l["route"] == idx),
                route["count"],
            )

    def test_lambda_workflow_with_mixed_case_headers(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(
            os.environ, DB_FILE=tmp + "/isolated.db"
        ), patch.multiple(app, TABLE=None, KEY="MixedCase"):

            def post(action, rev, expected=200, **more):
                req = {
                    "requestContext": {"http": {"method": "POST"}},
                    "rawPath": "/api",
                    "headers": {
                        "Content-Type": "application/json; charset=utf-8",
                        "X-Demo-Key": "MixedCase",
                    },
                    "body": json.dumps(dict(action=action, rev=rev, **more)),
                }
                result = app.handler(req, None)
                self.assertEqual(result["statusCode"], expected, result["body"][:120])
                return json.loads(result["body"])

            s = seed()["settings"]
            s.update(temp=5)
            first = post("settings", "0", settings=s)
            self.assertEqual(app.read()["settings"]["temp"], 5)
            ok = post("approve", first["rev"])
            d = post("dispatch", ok["rev"])
            a = post("claim", d["rev"], job=0, owner=1)
            post("claim", d["rev"], 409, job=0, owner=2)
            post("claim", a["rev"], 400, job=0, owner=2)
            post("claim", a["rev"], 400, job=1, owner=1)
            b = post("release", a["rev"], job=0, owner=1)
            c = post("claim", b["rev"], job=0, owner=2)
            post("complete", c["rev"], 400, job=0, owner=2)
            e = post("depart", c["rev"], job=0, owner=2)
            post("complete", e["rev"], 400, job=0, owner=1)
            end = post("complete", e["rev"], job=0, owner=2)
            self.assertEqual(end["jobs"][0]["status"], "Delivered")
            self.assertNotIn("jobs", post("reset", end["rev"]))
