---
'@rocket.chat/meteor': patch
---

Fixes `teams.listRoomsOfUser` always returning `offset: 0` instead of the requested offset.
