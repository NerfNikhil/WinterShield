"""Deterministic drill model. All distances, locations and weights are synthetic."""

import heapq
import math
from collections import deque

# Intersections on the illustrated map. River crossings at 5-6 and 12-13.
POINTS = [
    (108, 103),
    (247, 117),
    (396, 86),
    (519, 105),
    (635, 88),
    (696, 110),
    (814, 135),
    (89, 269),
    (222, 236),
    (363, 255),
    (496, 222),
    (608, 237),
    (672, 278),
    (802, 290),
    (117, 435),
    (258, 395),
    (383, 442),
    (519, 383),
    (610, 425),
    (713, 429),
    (823, 461),
]
PLACES = [
    "Shastri Nagar",
    "Gulabi Bagh",
    "Kamla Nagar",
    "Civil Lines",
    "Timarpur",
    "Majnu Ka Tilla",
    "Seelampur",
    "Patel Nagar",
    "Karol Bagh",
    "Sadar Bazaar",
    "Kashmere Gate",
    "Yamuna Bazaar",
    "Red Fort",
    "Shahdara",
    "Rajendra Nagar",
    "Paharganj",
    "New Delhi Station",
    "Daryaganj",
    "Raj Ghat",
    "Geeta Colony",
    "Laxmi Nagar",
]
EDGES = [(i, i + 1) for i in range(20) if i % 7 != 6 and i != 18]
EDGES += [(i, i + 7) for i in range(14) if i != 12] + [
    (1, 7),
    (2, 8),
    (3, 9),
    (8, 16),
    (10, 16),
    (11, 17),
    (13, 19),
]
HUBS = [1, 3, 7, 17, 13]
SITES = [10, 16, 6, 8, 18, 2]
BASE = dict(
    temp=9, volunteers=14, blankets=130, beds=[24, 26, 18, 28, 24], blocked=False
)


def seed():
    return dict(
        settings=BASE.copy(),
        reports=[
            dict(node=n, count=c, exposed=e, priority=p)
            for n, c, e, p in zip(
                SITES, [24, 18, 16, 14, 16, 12], [1, 1, 1, 0, 0, 0], [1, 1, 0, 1, 0, 0]
            )
        ],
        phase="Draft",
        history=[],
    )


def roads(blocked):
    graph = [[] for _ in POINTS]
    for u, v in EDGES:
        if blocked and (u, v) == (12, 13):
            continue
        cost = round(math.dist(POINTS[u], POINTS[v]))
        graph[u].append((cost, v))
        graph[v].append((cost, u))
    return graph


def paths(graph, src):
    queue = [(0, src, [src])]
    found = {}
    while queue:
        d, u, path = heapq.heappop(queue)
        if u in found:
            continue
        found[u] = (d, path)
        for w, v in graph[u]:
            if v not in found:
                heapq.heappush(queue, (d + w, v, path + [v]))
    return found


def flow(graph, limit):
    """Successive shortest augmenting paths with negative residual edges."""
    total = 0
    while total < limit:
        dist = [math.inf] * len(graph)
        dist[0] = 0
        prev = {}
        todo = deque([0])
        while todo:
            u = todo.popleft()
            for edge in graph[u]:
                v, capacity, cost, _ = edge
                if capacity and dist[v] > dist[u] + cost:
                    dist[v] = dist[u] + cost
                    prev[v] = (u, edge)
                    todo.append(v)
        if 1 not in prev:
            break
        amount = limit - total
        v = 1
        while v:
            v, e = prev[v]
            amount = min(amount, e[1])
        v = 1
        while v:
            v, e = prev[v]
            e[1] -= amount
            e[3][1] += amount
        total += amount
    return total


def greedy_distance(rows, network, beds, limit):
    """Same coverage budget and priority order, nearest available beds first."""
    free = beds.copy()
    total = 0
    for row in rows:
        remaining = min(row["count"], limit)
        options = paths(network, row["node"])
        for dist, j in sorted(
            (options[h][0], j) for j, h in enumerate(HUBS) if h in options
        ):
            take = min(remaining, free[j])
            total += dist * take
            free[j] -= take
            remaining -= take
            limit -= take
            if not remaining:
                break
    return total


def plan(state):
    s = state["settings"]
    rows = []
    for report in state["reports"]:
        score = min(
            100,
            20
            + 30 * report["exposed"]
            + 30 * report["priority"]
            + max(0, 10 - s["temp"]) * 3,
        )
        rows.append(dict(report, score=score, assigned=0))
    rows.sort(key=lambda x: -x["score"])
    graph = [[] for _ in range(2 + len(rows) + len(HUBS))]

    def link(u, v, capacity, cost):
        forward = [v, capacity, cost, None]
        backward = [u, 0, -cost, forward]
        forward[3] = backward
        graph[u].append(forward)
        graph[v].append(backward)
        return backward

    network = roads(s["blocked"])
    pairs = []
    for i, row in enumerate(rows):
        u = 2 + i
        link(0, u, row["count"], (100 - row["score"]) * 10000000)
        options = paths(network, row["node"])
        for j, hub in enumerate(HUBS):
            if hub in options:
                distance, path = options[hub]
                reverse = link(u, 2 + len(rows) + j, row["count"], distance)
                pairs.append((row, j, path, distance, reverse))
    for j, beds in enumerate(s["beds"]):
        link(2 + len(rows) + j, 1, beds, 0)
    demand = sum(r["count"] for r in rows)
    limits = {
        "Beds": sum(s["beds"]),
        "Blankets": s["blankets"],
        "Volunteer capacity": 10 * s["volunteers"],
    }
    covered = flow(graph, min(limits.values()))
    routes = []
    used = [0] * len(HUBS)
    for row, j, path, d, reverse in pairs:
        count = reverse[1]
        if count:
            used[j] += count
            row["assigned"] += count
            routes.append(
                dict(src=row["node"], hub=HUBS[j], count=count, path=path, cost=d)
            )
    return dict(
        rows=rows,
        routes=routes,
        demand=demand,
        covered=covered,
        used=used,
        limits=limits,
        critical=sum(r["score"] >= 80 for r in rows),
        greedy=greedy_distance(rows, network, s["beds"], covered),
        distance=sum(r["count"] * r["cost"] for r in routes),
    )
