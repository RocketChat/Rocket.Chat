---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
'@rocket.chat/core-services': patch
'@rocket.chat/models': patch
'@rocket.chat/model-typings': patch
---

Fixes `teams.listRooms`, `teams.listRoomsOfUser` and `teams.members` ignoring the `sort` query parameter.
