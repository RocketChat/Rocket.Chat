---
'@rocket.chat/rest-typings': patch
'@rocket.chat/meteor': patch
---

Fixes `channels.messages` rejecting requests that identify the channel by `roomName` instead of `roomId`.
