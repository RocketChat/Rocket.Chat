---
'@rocket.chat/meteor': patch
---

Fixes `teams.listChildren` returning an error when no rooms or discussions match, by defaulting the total count to 0 for empty results
