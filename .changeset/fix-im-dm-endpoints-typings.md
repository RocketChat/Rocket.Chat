---
'@rocket.chat/rest-typings': patch
'@rocket.chat/meteor': patch
---

Fixes `im.messages.others` parameter types to accept required `roomId`, and `im.list` and `im.list.everyone` (and `dm.*` aliases) parameter types to accept supported pagination and sort query options
