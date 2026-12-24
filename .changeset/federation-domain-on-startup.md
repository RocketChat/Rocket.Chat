---
'@rocket.chat/meteor': patch
'@rocket.chat/federation-matrix': patch
---

Fixes native federation sometimes running without the server's domain after a restart or a license change, which made remote servers reject every request until the next restart
