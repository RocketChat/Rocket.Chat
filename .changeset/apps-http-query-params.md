---
'@rocket.chat/meteor': patch
---

Fixes HTTP requests made by apps ignoring the `query` option and leaving params with an empty value out of the URL
