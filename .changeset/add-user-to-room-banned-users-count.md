---
'@rocket.chat/meteor': patch
---

Fixes `addUserToRoom` double-decrementing `rooms.usersCount` when re-adding a banned user (e.g., via `POST /api/v1/teams.addMembers`).
