---
'@rocket.chat/meteor': patch
'@rocket.chat/agenda': patch
---

Fixes a scheduled job no longer running on an instance until it is restarted when the database fails to save one of its runs, for example during a brief database outage
