---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
'@rocket.chat/models': patch
'@rocket.chat/model-typings': patch
---

Fixes `users.deactivateIdle` deactivating the user who calls it, and rejects a negative `daysIdle`
