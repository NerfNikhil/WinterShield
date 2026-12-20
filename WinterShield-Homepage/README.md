# WinterShield

**Twelve people need blankets near Yamuna Bazaar. Two volunteers are ready to go. Who takes the trip?**

WinterShield is a winter relief exercise for citizens, NGO coordinators and volunteers in Delhi. Follow a request from a Hinglish note to a confirmed handover, or use the separate simulator to plan for a shelter closure on a 3°C night.

[**Watch the two-minute demo ↗**](https://youtu.be/OERUOxTo2lA) · [Run locally](#run-locally) · [Read the code](WinterShield-GitHub/) · [Project write-up](WinterShield-GitHub/SUBMISSION.md)

[![WinterShield role selection with citizen, NGO coordinator and volunteer workspaces](wintershield.jpg)](https://youtu.be/OERUOxTo2lA)

## One request across three screens

1. **Asha reports a need.** She enters “Yamuna Bazaar mein 12 log bahar hain” and checks the suggested location and count before sending.
2. **Meera reserves 12 blankets.** She reviews the available depots and approves a pickup. Across five depots, free stock falls from 170 to 158.
3. **Kabir claims the trip.** If Tara submits the same claim from the same board revision, only one volunteer gets the job. Asha can follow the status. The assigned volunteer confirms the handover.

| After approval | After handover |
| --- | --- |
| [![Dashboard with twelve reserved and zero delivered](reservation.jpg)](reservation.jpg) | [![Dashboard with zero reserved and twelve delivered](delivered.jpg)](delivered.jpg) |
| 158 available · 12 reserved · 0 delivered | 158 available · 0 reserved · 12 delivered |

The coordinator can cancel an unclaimed reservation to return stock. Confirming delivery never subtracts those blankets a second time.

## Try the hardest case in one command

From the **repository root**, run this with Python 3.12 or later. On macOS or Linux use `python3` in place of `py`.

```sh
py verify_demo.py
```

[The verification script](verify_demo.py) starts two workers together against the real request handler using an isolated SQLite database. It checks that one claim returns HTTP 200 and the other HTTP 409, then verifies the citizen sees delivery of 12 blankets and the coordinator still has 158 available. Either volunteer can win. It also runs the three planning scenarios below. No cloud credentials or additional packages are needed.

## Why are 14 beds empty when 20 people still need shelter?

In the separate **cold-wave simulator**, a shelter closes and a bridge is blocked. The remaining shelters have 94 beds and there are 90 blankets. Eight volunteers can cover ten people each, so only 80 can be assigned. Reopening six beds alone would leave the same 20 people waiting.

| Scenario | Beds | Blankets | Volunteers | People assigned |
| --- | ---: | ---: | ---: | ---: |
| Normal conditions | 120 | 130 | 14 | 100 / 100 |
| Cold wave | 94 | 90 | 8 | 80 / 100 |
| Add 6 beds, 10 blankets and 2 volunteers | 100 | 100 | 10 | 100 / 100 |

[The planner](WinterShield-GitHub/planner.py) uses Dijkstra’s algorithm to find paths around closures. A min-cost flow solver maximizes coverage, then prioritizes higher-risk groups, then minimizes travel cost. In the cold-wave example, the solver reduced the schematic route cost from 19,282 to 15,408 compared with nearest-first assignment for the same 80 people. These are graph units, not travel times. [Model assumptions and limitations](WinterShield-GitHub/SIMULATOR.md)

## Where AWS fits

```mermaid
flowchart TD
  A[Citizen] --> D[Browser interface]
  B[NGO coordinator] --> D
  C[Volunteer] --> D
  D --> E[AWS SAM CLI local HTTP API]
  E --> F[Python Lambda handler in Docker]
  F --> G[Dispatch and role checks]
  F --> H[Cold-wave simulator]
  G --> I[Boto3]
  H --> I
  I --> J[(DynamoDB Local)]
```

The [local SAM template](WinterShield-GitHub/template-local.yaml) connects the handler to DynamoDB Local over a Docker network. The recorded walkthrough uses a direct Python server with DynamoDB Local. The [cloud template](WinterShield-GitHub/template.yaml) targets API Gateway, Lambda and DynamoDB for optional deployment. This submission runs locally.

[Dispatch writes](WinterShield-GitHub/operations.py) check the current board revision and commit related changes together in a DynamoDB transaction. A stale update requires a refresh. Sharing one revision makes the small exercise easy to reason about, but unrelated edits can also conflict. A larger pilot would need per-request and per-depot version checks.

## Run locally

Open the [WinterShield-GitHub](WinterShield-GitHub/) folder after cloning or extracting the repository. Pick one launcher on Windows and keep its terminal open.

| Mode | Launcher | Open |
| --- | --- | --- |
| Python and SQLite | `start_windows.bat` | http://127.0.0.1:8080 |
| AWS SAM CLI and DynamoDB Local | `start_sam_windows.bat` | http://127.0.0.1:3000 |

The SAM path needs Docker Desktop running, the AWS SAM CLI, Python and Boto3. For other platforms and setup details see the [run guide](WinterShield-GitHub/README.md).

Open three fresh tabs at the same address. Local practice accounts are Asha (citizen, 1428), Meera (NGO, 6139) and Kabir (volunteer, 2537). Start with **New report → Example**. Allow about five seconds for updates after switching tabs.

### Tests

From the repository root on Windows, run the full 22-test unit suite.

```bat
cd WinterShield-GitHub
py -m unittest discover -s tests -v
```

Tests include permission checks, competing claims, stock restoration and 300 seeded planner scenarios. [Browser workflow](WinterShield-GitHub/tests/portals.py) · [Engineering decisions](WinterShield-GitHub/ENGINEERING.md) · [AWS setup](WinterShield-GitHub/AWS.md)

**Scope.** All examples are fictional. The app does not contact emergency services. Volunteers self-report delivery. Location sharing is optional. Use synthetic data only.

**Credits.** OpenAI ChatGPT and Codex assisted with design, implementation, debugging, tests, documentation and demo preparation. [Leaflet license](WinterShield-GitHub/LEAFLET-LICENSE.txt) · [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [OSRM](https://project-osrm.org/) · [Open-Meteo](https://open-meteo.com/)
