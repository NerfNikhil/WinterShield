"""Run from the repository root with Python 3.12+. Uses disposable SQLite only."""
import os
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

source = Path(__file__).resolve().parent / "WinterShield-GitHub"
if not (source / "app.py").exists():
    sys.exit("Place verify_demo.py next to the WinterShield-GitHub directory.")
sys.path[:0] = [str(source), str(source / "tests")]
for name in ("DEMO_KEY", "STATE_TABLE", "BEDROCK_MODEL", "DRILL_LOCAL_ENDPOINT"):
    os.environ.pop(name, None)

from planner import plan, seed
from test_operations import Portals


def drill():
    state = seed()
    for label, overrides, expected in [
        ("Baseline", {}, 100),
        ("Cold wave", dict(temp=3, volunteers=8, blankets=90,
                           beds=[24, 0, 18, 28, 24], blocked=True), 80),
        ("Recovery", dict(volunteers=10, blankets=100, beds=[24, 0, 24, 28, 24]), 100)
    ]:
        state["settings"].update(overrides)
        p = plan(state)
        print(f"{label:10}   {p['covered']:3}/{p['demand']} assigned   "
              f"cost {p['distance']}   nearest-first {p['greedy']}")
        if p["covered"] != expected or p["distance"] > p["greedy"]:
            raise RuntimeError("Planner check failed")


def dispatch():
    case = Portals("test_concurrent_claim")
    try:
        case.setUp()
        stock = lambda: sum(case.hit("meera")["stock"])
        case.assertEqual(stock(), 170)
        rev = case.approve()["rev"]
        case.assertEqual(stock(), 158)
        gate = Barrier(2, timeout=10)

        def claim(user):
            gate.wait()
            return user, case.send(user, action="claim", rev=rev, id=1)[0]

        with ThreadPoolExecutor(2) as pool:
            replies = dict(pool.map(claim, ("kabir", "tara")))
        print("Concurrent claims", replies)
        case.assertEqual(sorted(replies.values()), [200, 409])
        winner = next(u for u in replies if replies[u] == 200)
        for action in ("depart", "complete"):
            case.hit(winner, action=action, rev=case.hit(winner)["rev"], id=1)
        row = case.hit("asha")["cases"][0]
        case.assertEqual((row["status"], row["count"], stock()), ("Delivered", 12, 158))
        print(f"Delivered {row['count']}  |  Free stock {stock()}  |  No second deduction")
    finally:
        case.doCleanups()


if __name__ == "__main__":
    drill()
    dispatch()
    print("PASS   Local simulation and SQLite handler checks")
