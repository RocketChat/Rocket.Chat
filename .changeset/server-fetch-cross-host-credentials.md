---
'@rocket.chat/server-fetch': patch
'@rocket.chat/meteor': patch
---

Fixes outgoing server requests sending their `Authorization` and `Cookie` headers to another host when a redirect leads there
