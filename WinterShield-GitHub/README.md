# WinterShield V3 | Delhi winter relief drill

Who is taking 12 blankets to Yamuna Bazaar? WinterShield lets a citizen report a need, an NGO reserve stock and a volunteer claim one trip. Each person sees the part they can act on. This is a fictional training exercise. It cannot contact emergency services.

## Start on Windows

Extract the entire ZIP into a new folder. Open the folder containing app.py. Stop any old server on the same port with Ctrl+C. Keep the new terminal open.

| Double-click one file | Open after startup | Requirements |
| --- | --- | --- |
| start_windows.bat | http://127.0.0.1:8080 | Python 3.12+ with SQLite. Quickest first run |
| start_sam_windows.bat | http://127.0.0.1:3000 | Docker Desktop running, SAM CLI, py and boto3 |
| start_direct_windows.bat | http://127.0.0.1:8080 | Docker Desktop, py and boto3. Same DynamoDB Local data as SAM |

No AWS account is needed for these modes. SAM may take a while to download the Lambda image. If boto3 is missing, run `py -m pip install boto3`. If the page looks old, press Ctrl+Shift+R. Check the terminal and /ops for errors. An unauthenticated /ops should return an authentication error. The /api address returns simulator JSON.

The Docker launchers reuse wintershield-db on port 8000 and wintershield-network. V3 writes separate records in the WinterShield table. Do not delete your container. For anything you want to keep, back up the database separately. SQLite and DynamoDB are independent. To switch between launchers, stop the server first.

## Run the handoff

Open the same home URL in three fresh tabs with Ctrl+T. Avoid Duplicate Tab, which can copy sign-in state. Local practice codes are public.

| Role | Profile | Code | Second profile |
| --- | --- | --- | --- |
| Citizen | Asha | 1428 | Neel 5086 |
| NGO coordinator | Meera | 6139 | |
| Volunteer | Kabir | 2537 | Tara 8471 |

1. As Asha, create a report. Click Example, check Yamuna Bazaar and 12 people, then submit.
2. As Meera, review it. Check the suggested depot and approve. On a fresh board 170 free blankets become 158 free and 12 reserved.
3. As Kabir, claim the delivery and start the trip. Return to Asha to see En route.
4. As Kabir, confirm delivery. Reload Asha's tab. Meera should now see 12 delivered, zero reserved and 158 available. Open Analytics and the activity history.
5. For a concurrency demo, open Tara in a fourth tab before Kabir claims another delivery. Try claiming the same job. Only one claim can succeed.

Allow about five seconds after switching tabs. Close any open dialog to resume updates. Use refresh if needed. One active request per area prevents double counting. On a repeat run choose another site or finish the old request. Stock persists across runs.

## Try a second challenge

Open /simulation. Apply the 3°C cold-wave preset. With the initial six reports, the planner can place 80 of 100 people. Inspect the blocked route and preview recovery. The simulator has independent data. Its reset does not affect dispatch.

## Other platforms and checks

Use a fresh environment without AWS environment variables. Run `python3 app.py` for SQLite on port 8080. Alternatively build with `docker build -t wintershield .` and run `docker run --rm -p 127.0.0.1:8080:8080 -v ws3:/data wintershield`.

Run from the repository root using Python 3.12+ and Node for the startup check.

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python -m unittest discover -s tests -v
python tests/aws_smoke.py
node tests/startup.cjs
python tests/portals.py
python tests/browser_smoke.py
```

See [DEMO.md](DEMO.md) for narration, [SUBMISSION.md](SUBMISSION.md) for the project description, [ENGINEERING.md](ENGINEERING.md) for trade-offs, [SIMULATOR.md](SIMULATOR.md) for the optimizer and [AWS.md](AWS.md) for optional hosting. Leaflet is bundled under the included license. Internet features have separate provider terms. Use fictional data only.

## Winter Hacks

[Read the project write-up and AI disclosure](SUBMISSION.md). The demo shows a fictional workflow using DynamoDB Local. To run it through the AWS SAM CLI on Windows, use start_sam_windows.bat. The local template connects the Lambda handler to the database on the Docker network. The cloud template is optional.
