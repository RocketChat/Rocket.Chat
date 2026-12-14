---
'@rocket.chat/meteor': patch
---

Fixes an OAuth authorization request with a malformed login token never getting an answer, or stopping the server when it is set to exit on unhandled errors; it now answers "Invalid token"
