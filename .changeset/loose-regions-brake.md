---
'@rocket.chat/meteor': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/rest-typings': minor
---

Adds `currentE2eKeyId` to the `e2e.resetRoomKey` endpoint. With it, the server refuses a reset when the room key has already changed.
