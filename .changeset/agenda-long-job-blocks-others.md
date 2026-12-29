---
'@rocket.chat/meteor': patch
'@rocket.chat/agenda': patch
---

Fixes a scheduled job that runs for more than 10 minutes delaying the other scheduled jobs of the same instance until it finishes
