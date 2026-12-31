---
'@rocket.chat/meteor': patch
---

Fixes incoming webhooks with a script skipping it on `GET` requests and posting an empty message; the script now runs and receives the query parameters
