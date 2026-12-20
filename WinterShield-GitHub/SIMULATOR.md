# Cold-wave simulator at /simulation only

## Where decisions happen

```mermaid
flowchart TD
  A[Manual note or fictional card] --> B{Extraction mode}
  B --> C[Local phrase classifier]
  B --> D[Optional Bedrock]
  C --> E[Coordinator checks fields]
  D --> E
  E --> F[Validate and reject duplicate sites]
  F --> G[Versioned drill state]
  H[Weather and capacity editor] --> G
  G --> I[Dijkstra road paths]
  I --> J[Min-cost maximum flow]
  I --> K[Nearest-first comparison]
  J --> L[Review map and shortfall]
  K --> L
  L --> M{Coordinator decision}
  M -->|Revise| H
  M -->|Approve| N[Locked plan]
  N --> O[Simulated dispatch]
```

### Inputs and invariants

The 21 named points use an illustration coordinate system. Five are shelter sites. The API accepts at most one active report per other point and 1–100 people per report. A same-location warning limits double counting but can also block a second distinct group. The demonstration uses a single shared scenario.

Each assignment consumes one bed and one blanket. Ten people use one pooled volunteer slot. The drill does not model shifts, vehicle seats, individual volunteer itineraries, arrivals or time windows. Shelter capacity is the number of beds available to this drill. Assignments are hypothetical and people at one site can be split across shelters.

### Why a flow network?

The solver first finds the cheapest path from each site to each shelter with Dijkstra. The edge cost is rounded Euclidean length on the sketch. Removing the southern crossing leaves the northern crossing available.

Each source-to-site edge carries the reported count. Site-to-shelter edges carry travel costs. Shelter-to-sink edges enforce beds. An overall flow cap enforces available blankets and volunteer capacity. Reverse residual edges let a later assignment replace an earlier one. A queue-based shortest path search handles negative reverse costs. This small bounded graph makes that simple implementation practical.

The objectives are ordered.

1. Assign as many people as possible.
2. Maximize the sum of priority scores among assigned people.
3. Minimize total schematic travel cost across assigned people.

The second objective charges 10,000,000 units per missed score point. This exceeds any possible difference in total travel on the current graph. At most 500 people can be assigned. A simple path has at most 20 edges and each current edge costs less than 1,000 units. Revisit the bound if the limits or map change.

The score is 20 plus 30 for reported outdoor exposure, 30 for explicitly requested support and three per degree below 10°C, capped at 100. A score of 80 is critical, 50 is high. Scores are illustrative. A colder scenario may change labels without changing the assignment order. Identical scores favor shorter travel, which can disadvantage remote groups.

### Why compare with nearest first?

The comparator visits sites in descending score order and consumes the nearest free beds until it reaches the same coverage budget. On equal scores it preserves input order. The optimizer can rearrange these choices across the city. The dashboard recomputes both costs on every plan. Neither number estimates real kilometres, time or lives saved.

### Recovery and state

Because all locations remain connected, the minimum of demand, total beds, blankets and ten times the volunteer count predicts coverage. The recovery preview adds only the missing amounts, assigning hypothetical beds to the smallest open shelters first. It respects the form limits. When every shelter is closed or the demand exceeds available input limits, the preview can still show a shortfall. Reopening shelters requires a manual edit.

Every POST mutation carries the prior revision. SQLite checks an update predicate or unique insert. DynamoDB checks a condition on the same item. Reset creates a new revision. Only a draft can be edited. Approval can be withdrawn before dispatch. A dispatched drill must be reset to start over. The last 60 actions survive until reset. This is a convenience log, not a compliance audit record.

### API

GET /api returns the drill, plan, geometry and model availability. POST /api accepts JSON with an action field. For edits, copy rev from the latest GET response.

| Action | Additional fields |
| --- | --- |
| extract | note, optional photo as base64 JPEG. No mutation |
| report | node, count, exposed and priority as integers. Flags are 0 or 1 |
| settings | settings object with temp, volunteers, blankets, five beds counts and blocked boolean |
| approve, reopen, dispatch, reset | No additional fields |

Invalid changes return 400. Missing demo key returns 401 when enabled. Stale revisions return 409. Only fixed static asset paths are served.

## Volunteer shifts and concurrency

Dispatch walks assignments in solver order, splitting them into batches of ten people. A batch can span several short route fragments. Each shift stores the indices of those assignments and its share of each. The scenario is locked during dispatch, so these indices remain stable. One volunteer can claim one shift, release it before leaving, depart, then confirm a delivery. Status updates require both the correct simulated owner and the current drill revision. Two operators using an old revision cannot both claim the same batch. A single revision protects the whole drill, so unrelated simultaneous changes can also conflict. A stale client should check the refreshed board and retry if appropriate.

POST /api accepts claim, release, depart and complete with rev, job (zero-based shift index) and owner (one-based volunteer number). A switchable demo ID offers no real authentication. This is a simulation.

## Language support

field.py converts short spans into character-trigram frequency vectors. It uses cosine similarity to a small, hand-labeled phrase set to suggest outdoor exposure and an assistance request. Negative examples veto some positive matches. This is a lightweight nearest-neighbor model with no measured language accuracy. Site names use an English and Hindi gazetteer. Number extraction accepts digit tokens and selected Hindi words up to twenty. A user reviews each field. Optional Bedrock replaces local analysis when configured.

## Presentation and planning

Street previews illustrate geography without changing the optimization graph. Click Streets to request one OSRM route, cached by point pair in page memory. The street marker moves over twelve seconds. The six-second volunteer replay is schematic. Neither represents an ETA. Weather estimates use Open-Meteo and a fixed Delhi point. The alternative demand slider is a linear sensitivity calculation. Neither weather nor voice data can trigger an automatic dispatch.
