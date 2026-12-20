# WinterShield | Who is bringing the blankets?

A group of twelve people needs blankets near Yamuna Bazaar. A citizen has reported them. Two volunteers are willing to go. How do we avoid sending both while another area waits?

WinterShield is a Delhi winter relief simulation. A citizen can type a short Hinglish note, check the suggested headcount and follow progress. An NGO coordinator compares depots and reserves blankets. A volunteer claims the delivery, starts the trip and confirms handover. A second volunteer trying to claim the same job sees that the board has changed.

The distinction between a promise and a delivery matters. In our sample run, approval reduces free stock from 170 to 158 and reserves 12. Completion moves those 12 to delivered without subtracting them twice. The reporter can reload and see the result. The figures describe a fictional exercise.

A separate cold-wave simulator explores shelter closures, blocked roads and constrained volunteer capacity. Its sample night leaves 20 of 100 people unassigned. The recovery preview shows which resources would change that result.

## AWS implementation

The repository includes local and cloud AWS SAM templates targeting a Python Lambda behind an HTTP API. DynamoDB conditional transactions keep approvals and claims consistent. The recorded walkthrough uses Python and DynamoDB Local. Amazon Bedrock is optional for field extraction. The local demo works without a model or cloud credentials.

## Evidence and next steps

Run the three-tab walkthrough in README.md. The tests cover competing claims, permissions, stock changes and browser workflows. The next step is to validate the workflow with relief workers, including how to handle a missed pickup or a group needing supplies from multiple depots. No emergency services are connected.

## AI assistance and credits

OpenAI ChatGPT and Codex assisted with design, implementation, debugging, automated tests, documentation and the captioned walkthrough. The bundled Leaflet code and styles are credited in LEAFLET-LICENSE.txt. Optional map data comes from OpenStreetMap contributors, street routing from OSRM and weather from Open-Meteo.
