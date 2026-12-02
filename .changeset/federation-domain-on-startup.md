---
'@rocket.chat/meteor': patch
---

Fixes native federation sometimes starting without the server's domain after a restart, which made remote servers reject every request until the next restart
