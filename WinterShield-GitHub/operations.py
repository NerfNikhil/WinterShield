"""WinterShield V3. A bounded, multi-user dispatch exercise."""

import base64
import hashlib
import hmac
import json
import math
import os
import secrets
import time
from planner import PLACES, HUBS, roads, paths

USERS = {
    "asha": ("Asha", "citizen", "1428"),
    "neel": ("Neel", "citizen", "5086"),
    "meera": ("Meera", "ngo", "6139"),
    "kabir": ("Kabir", "volunteer", "2537"),
    "tara": ("Tara", "volunteer", "8471"),
}
GEO = [
    [28.670, 77.182],
    [28.673, 77.192],
    [28.681, 77.204],
    [28.681, 77.225],
    [28.704, 77.223],
    [28.699, 77.228],
    [28.669, 77.266],
    [28.645, 77.169],
    [28.651, 77.190],
    [28.658, 77.213],
    [28.667, 77.2281],
    [28.665, 77.239],
    [28.656, 77.241],
    [28.674, 77.291],
    [28.637, 77.181],
    [28.643, 77.213],
    [28.647, 77.241],
    [28.641, 77.249],
    [28.654, 77.272],
    [28.630, 77.278],
]
BOARD = "ws3#board"


class Problem(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def require(check, message, status=400):
    if not check:
        raise Problem(status, message)


def integer(v, a, b):
    require(type(v) == int and a <= v <= b, f"Enter an integer between {a} and {b}.")
    return v


def key(name):
    return {"id": {"S": name}}


def read(app, name):
    db = app.database()
    if app.TABLE:
        item = db.get_item(TableName=app.TABLE, Key=key(name), ConsistentRead=True).get(
            "Item"
        )
        return json.loads(item["body"]["S"]) if item else None
    try:
        db.execute(
            "CREATE TABLE IF NOT EXISTS ops (id TEXT PRIMARY KEY,rev TEXT,body TEXT)"
        )
        data = db.execute("SELECT body FROM ops WHERE id=?", (name,)).fetchone()
        return json.loads(data[0]) if data else None
    finally:
        db.close()


def commit(app, name, record, extra=None):
    """Compare-and-swap the aggregate and atomically project its latest change."""
    old = record.get("rev", "0")
    record["rev"] = secrets.token_hex(12)
    data = {name: record, **(extra or {})}
    db = app.database()
    if app.TABLE:
        items = []
        for k, v in data.items():
            item = {
                **key(k),
                "body": {"S": json.dumps(v, ensure_ascii=False)},
                "rev": {"S": record["rev"]},
            }
            if "expires" in v:
                item["expires"] = {"N": str(v["expires"])}
            put = {"TableName": app.TABLE, "Item": item}
            if k == name:
                put["ConditionExpression"] = (
                    "attribute_not_exists(id)" if old == "0" else "rev = :old"
                )
                if old != "0":
                    put["ExpressionAttributeValues"] = {":old": {"S": old}}
            items.append({"Put": put})
        try:
            db.transact_write_items(TransactItems=items)
        except db.exceptions.TransactionCanceledException as e:
            if not any(
                r.get("Code") in ("ConditionalCheckFailed", "TransactionConflict")
                for r in e.response.get("CancellationReasons", [])
            ):
                raise
            raise Problem(
                409, "The board changed. Review the latest assignments and retry."
            )
    else:
        try:
            with db:
                db.execute("BEGIN IMMEDIATE")
                row = db.execute("SELECT rev FROM ops WHERE id=?", (name,)).fetchone()
                require(
                    (row[0] if row else "0") == old,
                    "The board changed. Review the latest assignments and retry.",
                    409,
                )
                for k, v in data.items():
                    db.execute(
                        "INSERT OR REPLACE INTO ops VALUES(?,?,?)",
                        (k, record["rev"], json.dumps(v)),
                    )
        finally:
            db.close()


def b64(v):
    return base64.urlsafe_b64encode(v).decode().rstrip("=")


def encode(v):
    return b64(json.dumps(v, separators=(",", ":")).encode())


def sign(text, secret):
    return b64(hmac.digest(secret.encode(), text.encode(), "sha256"))


def password(app, user):
    # Hosted exercises require private, separate codes derived from the deployment key.
    if app.KEY:
        return sign("ws3:" + user, app.KEY)[:20]
    return USERS[user][2]


def login(app, data):
    user = data.get("user")
    require(isinstance(user, str) and user in USERS, "Invalid account or code.", 401)
    now = int(time.time())
    k = "ws3#auth#" + user
    account = read(app, k) or {}
    failed = [t for t in account.get("failed", []) if t > now - 60]
    require(len(failed) < 6, "Too many login attempts. Wait one minute.", 429)
    if not hmac.compare_digest(
        str(data.get("code", "")).encode(), password(app, user).encode()
    ):
        account["failed"] = failed + [now]
        commit(app, k, account)
        raise Problem(401, "Invalid account or code.")
    sessions = {k: v for k, v in account.get("sessions", {}).items() if v["exp"] > now}
    if len(sessions) >= 8:
        del sessions[min(sessions, key=lambda k: sessions[k]["exp"])]
    sid = secrets.token_hex(12)
    secret = secrets.token_urlsafe(32)
    exp = now + 14400
    sessions[sid] = {"secret": secret, "exp": exp}
    account.update(failed=[], sessions=sessions, expires=exp)
    commit(app, k, account)
    msg = (
        encode({"alg": "HS256", "typ": "JWT"})
        + "."
        + encode({"sub": user, "exp": exp, "jti": sid, "aud": "ws3"})
    )
    return {"token": msg + "." + sign(msg, secret)}


def auth(app, headers, logout=False):
    try:
        token = headers["x-session"]
        if len(token) > 1024:
            raise ValueError()
        header, payload, signature = token.split(".")
        info = json.loads(base64.urlsafe_b64decode(payload + "==="))
        user = info["sub"]
        if user not in USERS:
            raise ValueError()
        k = "ws3#auth#" + user
        account = read(app, k)
        session = account["sessions"][info["jti"]]
        valid = (
            header == encode({"alg": "HS256", "typ": "JWT"})
            and info["aud"] == "ws3"
            and hmac.compare_digest(
                signature, sign(header + "." + payload, session["secret"])
            )
            and int(time.time()) < info["exp"] == session["exp"]
        )
        if not valid:
            raise ValueError()
    except (ValueError, KeyError, TypeError, UnicodeError):
        raise Problem(401, "Session expired. Sign in again.")
    if logout:
        del account["sessions"][info["jti"]]
        commit(app, k, account)
    return user


def seed():
    return dict(rev="0", stock=[38, 24, 32, 48, 28], cases=[], events=[], sequence=0)


def recommend(state, node):
    table = paths(roads(False), node)
    return sorted(
        [
            dict(hub=h, available=state["stock"][j], cost=table[h][0], path=table[h][1])
            for j, h in enumerate(HUBS)
        ],
        key=lambda v: v["cost"],
    )


def snapshot(state, user):
    name, role, _ = USERS[user]
    cases = []
    for item in state["cases"]:
        if role == "citizen" and item["author"] != user:
            continue
        if role == "volunteer" and item["status"] != "Open" and item["owner"] != user:
            continue
        out = {k: v for k, v in item.items() if k not in ["author", "position"]}
        if role == "ngo":
            out["options"] = recommend(state, item["node"])
            if item.get("position") and item["position"]["at"] > time.time() - 900:
                out["position"] = item["position"]
        cases.append(out)
    ids = {e["id"] for e in cases}
    events = [e for e in state["events"] if role == "ngo" or e["case"] in ids]
    if role != "ngo":
        events = [{k: v for k, v in e.items() if k != "actor"} for e in events]
    return dict(
        user=user,
        name=name,
        role=role,
        rev=state["rev"],
        cases=cases,
        events=events,
        stock=state["stock"] if role == "ngo" else [],
        places=PLACES,
        hubs=HUBS,
        geo=GEO,
    )


def mutate(app, state, user, d):
    role = USERS[user][1]
    act = d.get("action")
    require(
        act
        in {
            "citizen": ["submit", "withdraw"],
            "ngo": ["approve", "reject", "restock", "cancel"],
            "volunteer": [
                "claim",
                "release",
                "depart",
                "complete",
                "locate",
                "stopLocation",
            ],
        }[role],
        "This action belongs to another role.",
        403,
    )
    require(
        d.get("rev") == state["rev"],
        "Someone else updated the board. Check the latest state.",
        409,
    )
    now = int(time.time())
    row = None
    if act == "submit":
        require(
            len(state["cases"]) < 120,
            "Exercise limit reached. Export the activity log.",
        )
        n = integer(d["node"], 0, len(PLACES) - 1)
        require(n not in HUBS, "Choose a field site rather than a supply depot.")
        require(
            not any(
                x["node"] == n
                and x["status"]
                not in ("Delivered", "Rejected", "Withdrawn", "Cancelled")
                for x in state["cases"]
            ),
            "Another active request covers this area. Check with the coordinator before filing again.",
            409,
        )
        row = dict(
            id=len(state["cases"]) + 1,
            author=user,
            node=n,
            count=integer(d["count"], 1, 100),
            exposed=integer(d["exposed"], 0, 1),
            priority=integer(d["priority"], 0, 1),
            status="Pending",
            created=now,
            updated=now,
            owner=None,
            hub=None,
        )
        state["cases"].insert(0, row)
        message = "Report received"
    elif act == "restock":
        hub = integer(d["hub"], 0, len(PLACES) - 1)
        require(hub in HUBS, "Unknown depot.")
        n = integer(d["count"], 1, 500)
        state["stock"][HUBS.index(hub)] += n
        message = f"{n} blankets added at {PLACES[hub]}"
    else:
        cid = integer(d["id"], 1, 120)
        row = next((r for r in state["cases"] if r["id"] == cid), None)
        require(row is not None, "Unknown report.", 404)
        status = row["status"]
        if act == "withdraw":
            require(row["author"] == user, "Not your report.", 403)
        if act in ("release", "depart", "complete", "locate", "stopLocation"):
            require(
                row["owner"] == user, "Only the assigned volunteer can do this.", 403
            )
        expected = {
            "approve": "Pending",
            "withdraw": "Pending",
            "reject": "Pending",
            "claim": "Open",
            "cancel": "Open",
            "release": "Claimed",
            "depart": "Claimed",
            "complete": "En route",
            "locate": "En route",
            "stopLocation": "En route",
        }
        require(status == expected[act], "That action is no longer available.", 409)
        if act == "approve":
            hub = integer(d["hub"], 0, len(PLACES) - 1)
            require(hub in HUBS, "Unknown depot.")
            j = HUBS.index(hub)
            require(
                state["stock"][j] >= row["count"],
                "Insufficient blankets. Restock or choose another depot.",
            )
            state["stock"][j] -= row["count"]
            row.update(hub=hub, status="Open")
            message = "Approved and reserved at " + PLACES[hub]
        elif act == "cancel":
            state["stock"][HUBS.index(row["hub"])] += row["count"]
            row.update(status="Cancelled")
            message = "Cancelled and stock returned"
        elif act in ("withdraw", "reject"):
            row.update(status="Withdrawn" if act == "withdraw" else "Rejected")
            message = row["status"]
        elif act == "claim":
            require(
                not any(
                    x["owner"] == user and x["status"] in ("Claimed", "En route")
                    for x in state["cases"]
                ),
                "Finish or release your current assignment first.",
            )
            row.update(status="Claimed", owner=user)
            message = "Volunteer assigned"
        elif act == "release":
            row.update(status="Open", owner=None)
            message = "Shift available again"
        elif act == "depart":
            row.update(status="En route")
            message = "Blankets picked up"
        elif act == "complete":
            row.update(status="Delivered")
            row.pop("position", None)
            message = "Delivery confirmed"
        elif act == "locate":
            lat, lon = d["lat"], d["lon"]
            require(
                all(type(v) in (int, float) and math.isfinite(v) for v in (lat, lon))
                and -90 <= lat <= 90
                and -180 <= lon <= 180,
                "Invalid location.",
            )
            row["position"] = {"lat": round(lat, 3), "lon": round(lon, 3), "at": now}
            message = "Location shared for 15 minutes"
        elif act == "stopLocation":
            row.pop("position", None)
            message = "Location sharing stopped"
        row["updated"] = now
    state["sequence"] += 1
    event = dict(
        seq=state["sequence"],
        case=row["id"] if row else 0,
        actor=user,
        at=now,
        message=message,
    )
    state["events"] = [event] + state["events"][:149]
    extra = {f"ws3#event#{state['sequence']}": event}
    if row:
        extra[f"ws3#case#{row['id']}"] = {
            k: v for k, v in row.items() if k != "position"
        }
    if act in ("approve", "restock", "cancel"):
        extra["ws3#inventory"] = {"stock": state["stock"]}
    commit(app, BOARD, state, extra)


def route(app, method, headers, body):
    def respond(value, status=200):
        return status, "application/json", json.dumps(value, allow_nan=False)

    try:
        require(method in ("GET", "POST"), "Unsupported method.", 405)
        d = {}
        if method == "POST":
            require(
                "application/json" in headers.get("content-type", "").lower()
                and len(body) < 1500000,
                "Send JSON under 1.5 MB.",
            )
            d = json.loads(body)
            require(isinstance(d, dict), "Invalid request.")
        action = d.get("action")
        if action == "accounts":
            return respond(
                {
                    "accounts": [
                        dict(
                            user=u, name=v[0], role=v[1], code=None if app.KEY else v[2]
                        )
                        for u, v in USERS.items()
                    ]
                }
            )
        if action == "login":
            return respond(login(app, d))
        user = auth(app, headers, action == "logout")
        if action == "logout":
            return respond({"ok": True})
        if action == "extract":
            require(USERS[user][1] == "citizen", "Citizen only.", 403)
            return respond(app.extract(d))
        state = read(app, BOARD) or seed()
        if method == "POST":
            mutate(app, state, user, d)
        result = snapshot(state, user)
        result.update(
            ai=bool(app.MODEL),
            storage="DynamoDB" if app.TABLE else "SQLite",
            runtime=(
                "SAM Local"
                if os.getenv("AWS_SAM_LOCAL")
                else ("Lambda" if os.getenv("AWS_LAMBDA_FUNCTION_NAME") else "Python")
            ),
        )
        return respond(result)
    except Problem as err:
        return respond({"error": str(err)}, err.status)
    except (KeyError, ValueError, TypeError, IndexError):
        return respond({"error": "Check the fields and try again."}, 400)
    except Exception as err:
        print("Operations failure", type(err).__name__, flush=True)
        return respond(
            {"error": "Storage unavailable. Check the server and database connection."},
            503,
        )
