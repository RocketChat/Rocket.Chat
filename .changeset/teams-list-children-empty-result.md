---
"@rocket.chat/meteor": patch
---

Fixes `GET /api/v1/teams.listChildren` failing with HTTP 400 when zero rooms or discussions match the query.
