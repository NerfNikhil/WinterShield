import json
import os
import random
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import app
from planner import plan, seed, roads, paths, HUBS, PLACES


class PlannerTests(unittest.TestCase):
    def test_baseline(self):
        p = plan(seed())
        self.assertEqual((p["covered"], p["critical"], p["demand"]), (100, 2, 100))

    def test_road_closure(self):
        a = paths(roads(False), 12)[13]
        b = paths(roads(True), 12)[13]
        self.assertGreater(b[0], a[0])
        self.assertIn(5, b[1])

    def test_priority_before_distance(self):
        s = seed()
        s["settings"].update(beds=[0, 0, 0, 0, 10])
        p = plan(s)
        self.assertEqual(sum(r["assigned"] for r in p["rows"] if r["score"] >= 80), 10)

    def test_empty(self):
        s = seed()
        s["settings"].update(volunteers=0)
        self.assertEqual(plan(s)["routes"], [])

    def test_random_conservation(self):
        rand = random.Random(42)
        for _ in range(300):
            s = seed()
            x = s["settings"]
            x.update(
                beds=[rand.randint(0, 40) for h in HUBS],
                blankets=rand.randint(0, 150),
                volunteers=rand.randint(0, 20),
                blocked=rand.choice([True, False]),
                temp=rand.randint(-10, 20),
            )
            p = plan(s)
            self.assertEqual(p["covered"], min(p["demand"], *p["limits"].values()))
            self.assertLessEqual(p["distance"], p["greedy"])
            self.assertEqual(sum(p["used"]), p["covered"])
            self.assertEqual(sum(r["count"] for r in p["routes"]), p["covered"])
            for used, beds in zip(p["used"], x["beds"]):
                self.assertLessEqual(used, beds)
            remaining = p["covered"]
            for r in p["rows"]:
                self.assertTrue(0 <= r["assigned"] <= r["count"])
                remaining -= r["assigned"]
            self.assertEqual(remaining, 0)
            for route in p["routes"]:
                self.assertEqual(route["path"][0], route["src"])
                self.assertEqual(route["path"][-1], route["hub"])
                if x["blocked"]:
                    self.assertFalse(
                        any(
                            {u, v} == {12, 13}
                            for u, v in zip(route["path"], route["path"][1:])
                        )
                    )

    def test_travel_optimum_by_enumeration(self):
        s = seed()
        s["reports"] = [
            dict(node=n, count=1, exposed=1, priority=1) for n in (10, 16, 18)
        ]
        s["settings"].update(beds=[1, 1, 1, 1, 1])
        from itertools import permutations

        options = [paths(roads(False), r["node"]) for r in s["reports"]]
        best = min(
            sum(m[h][0] for m, h in zip(options, hubs))
            for hubs in permutations(HUBS, 3)
        )
        self.assertEqual(plan(s)["distance"], best)


class ApiTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for m in [
            patch.dict(os.environ, DB_FILE=folder.name + "/state.db"),
            patch.multiple(app, TABLE=None, KEY="", MODEL=None),
        ]:
            m.start()
            self.addCleanup(m.stop)

    def post(self, action, rev="0", **kwargs):
        status, _, body = app.handle(
            "POST",
            "/api",
            {"content-type": "application/json"},
            json.dumps(dict(action=action, rev=rev, **kwargs)),
        )
        return status, json.loads(body)

    def test_extraction(self):
        status, d = self.post(
            "extract", note="Yamuna Bazaar mein 12 log bahar hain madad"
        )
        self.assertEqual(d, dict(node=11, count=12, exposed=1, priority=1))
        self.assertEqual(app.read()["rev"], "0")

    def test_duplicate_and_validation(self):
        for node, count in [(10, 4), (3, 2), (5, -1), (4, False), (99, 3)]:
            self.assertEqual(
                self.post("report", node=node, count=count, priority=1, exposed=0)[0],
                400,
            )
        self.assertEqual(
            self.post("report", node=4, count=3, priority=1, exposed=0)[0], 200
        )

    def test_conflicting_approvals(self):
        app.read()
        with ThreadPoolExecutor(4) as pool:
            statuses = list(pool.map(lambda i: self.post("approve")[0], range(4)))
        self.assertEqual(sorted(statuses), [200, 409, 409, 409])

    def test_lock_and_reset(self):
        self.assertEqual(self.post("dispatch")[0], 400)
        _, d = self.post("approve")
        self.assertEqual(
            self.post("report", d["rev"], node=4, count=1, priority=1, exposed=0)[0],
            400,
        )
        _, d = self.post("dispatch", d["rev"])
        self.assertEqual(d["phase"], "Dispatched")
        _, d = self.post("reset", d["rev"])
        self.assertEqual(d["phase"], "Draft")
        self.assertEqual(self.post("approve", "0")[0], 409)

    def test_lambda_and_key(self):
        event = dict(
            rawPath="/api", headers={}, requestContext={"http": {"method": "GET"}}
        )
        with patch.object(app, "KEY", "testkey"):
            self.assertEqual(app.handler(event, None)["statusCode"], 401)
            event["headers"]["x-demo-key"] = "testkey"
            self.assertEqual(app.handler(event, None)["statusCode"], 200)
            event["rawPath"] = "/../app.py"
            self.assertEqual(app.handler(event, None)["statusCode"], 404)
