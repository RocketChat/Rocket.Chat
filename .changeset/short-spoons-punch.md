---
'@rocket.chat/meteor': minor
'@rocket.chat/ddp-client': minor
'@rocket.chat/rest-typings': minor
---

Adds `key` to the `e2e.setRoomKeyID` endpoint. The web client now creates the key of an encrypted room in one request, so a failure between two requests cannot leave the room without a key.
