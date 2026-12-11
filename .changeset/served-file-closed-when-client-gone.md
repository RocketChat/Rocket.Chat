---
'@rocket.chat/meteor': patch
---

Fixes a noise suppression file staying open on the server when the client closed its connection before the download started.
