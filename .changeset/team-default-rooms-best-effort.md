---
'@rocket.chat/meteor': patch
---

Fixes adding a user to a team failing when the user cannot join one of the team's default rooms: the request now succeeds, the remaining members and their roles are still applied, and the failure is logged on the server.
