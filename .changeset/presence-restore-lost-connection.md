---
'@rocket.chat/meteor': patch
'@rocket.chat/presence': patch
'@rocket.chat/ddp-server': patch
'@rocket.chat/ddp-streamer': patch
'@rocket.chat/models': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/core-services': patch
---

Fixes users who stayed offline, or whose automatic away and back-online changes were not shown, while their connection was still open, after the server lost the record of that connection
