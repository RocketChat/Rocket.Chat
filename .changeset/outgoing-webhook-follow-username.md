---
'@rocket.chat/meteor': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
---

Fixes outgoing webhooks on a `@username` that stopped firing after the user changed their username, and that fired for whoever took the old username afterwards
