# Dispatch design

```mermaid
flowchart TD
  C[Citizen] --> P[Portal]
  M[Coordinator] --> P
  V[Volunteer] --> P
  P --> H[Python HTTP server or API Gateway and Lambda]
  H --> A[Session and role checks]
  A --> L[Request transitions]
  L --> S[SQLite or DynamoDB transaction]
  S --> R[Role filtered view]
  R --> P
```

## Where to look

- app.py serves fixed assets, routes /ops and runs the separate /api drill. web/portal.js renders the three workspaces. It polls while visible, roughly every five seconds. Browser alerts depend on permission and a running page.
- operations.py verifies the signed session against a server-side record on every authenticated request. Accounts are predefined. The client cannot assign its own role. Sessions expire after four hours and logout revokes the current session. The API limits failed sign-ins per account. Private demo codes are derived from the hosted key. Rotating that key alone does not revoke existing sessions.
- field.py suggests structured fields for human review. The optional model path requires configuration. The local language classifier has a small vocabulary and can miss negation or numbers. Always check the result.
- planner.py supplies shortest paths on a fixed graph. Dispatch chooses one depot with enough stock and ranks by graph cost. Optional online road comparisons use approximate site coordinates. A route animation illustrates a path. The simulator has a different allocation problem documented in SIMULATOR.md.

## What changes stock

| Action | Rule | Free stock |
| --- | --- | --- |
| Report | One active report per area | Unchanged |
| Approve | Coordinator selects an eligible depot | Subtract count |
| Cancel reservation | Coordinator before claim | Restore count |
| Claim | Volunteer with no other active trip | Unchanged |
| Release | Assigned volunteer before departure | Still reserved |
| Depart and confirm | Assigned volunteer in order | No second deduction |
| Restock | Coordinator enters positive quantity | Add quantity |

Every mutation checks the board revision. A conditional transaction commits the board, event and applicable case and inventory records together. A conflicting client must read the new version before retrying. A test starts two claims against one revision and checks that exactly one wins. The whole board is serialized, so independent requests can also conflict. This deliberately small exercise stops at 120 cases, keeps the latest 150 events in the board and retains separate event records. The activity window is not a permanent audit export.

## Limits and privacy

Practice accounts and local access codes are shared. Use only synthetic data on a trusted machine. The optional volunteer location is a single reading rounded to three decimals. The NGO can retrieve it for 15 minutes. It remains in board storage until stopped or completed. Case and event projections omit coordinates. Previously viewed information cannot be recalled. Skip location sharing during a public demo.

Weather, street routing and tiles can contact Open-Meteo, OSRM and map providers. Browser speech recognition may use remote processing. Bedrock can receive the submitted note and image when enabled. Omit names, identifying images and private addresses. The demand chart extrapolates the last hour of reports. It cannot predict a cold wave. Volunteers self-report delivery.

Before any operational pilot, use managed identity with enrollment and revocation, restrict data by organization, establish retention and incident policies, validate routes and allocation with field staff, support split loads and missing volunteers, move contention to per-case and depot records, test retries and failure recovery, and configure monitoring and budgets.
