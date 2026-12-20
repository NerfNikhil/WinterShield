# WinterShield | 96-second demo

Use three fresh tabs and an empty V3 board. The example uses Asha, Meera and Kabir. Use the steps in README.md. These are suggested voiceover lines for the silent walkthrough.

**0:00 · Twelve people outside. Who will bring the blankets?**

Follow one fictional request across three browser sessions in Delhi.

**0:06 · Asha spots a group near Yamuna Bazaar**

She can report a need and follow it here. Other citizens cannot see her reports.

**0:12 · From a Hinglish note to a request**

The local parser suggests the area and count. Asha checks the details before sending.

**0:18 · The request is pending**

Asha can still withdraw it. No blankets have moved.

**0:24 · Meera sees the request in her queue**

Five depots have 170 blankets available. The group needs 12.

**0:30 · Which depot can cover all twelve?**

The planner ranks eligible depots by path cost. Meera reviews Daryaganj.

**0:36 · Approval reserves stock immediately**

158 blankets remain free. The 12 reserved blankets do not count as delivered.

**0:42 · Kabir finds an open delivery**

Only approved requests appear here. Kabir can take one active trip at a time.

**0:48 · One delivery, one volunteer**

A conditional write protects this claim if another volunteer clicks at the same time.

**0:54 · Kabir starts the trip**

The status moves to En route. Sharing a location is optional.

**1:00 · Asha can see help is on the way**

The dashboard checks for updates while open. Asha sees progress without a phone call.

**1:06 · Kabir confirms the handover**

Only the assigned volunteer can complete this trip. Confirmation is self-reported.

**1:12 · The update survives a page reload**

This walkthrough uses Python and DynamoDB Local. The record persists across sessions.

**1:18 · 12 delivered. Zero reserved. 158 still available.**

The handover closes the request. Stock was already deducted at approval.

**1:24 · What if the same demand continues?**

A six-hour projection uses the last hour of reports. It is a planning scenario.

**1:30 · Every handoff leaves a record**

One request, three roles, five actions. The AWS SAM template targets Lambda and DynamoDB.

