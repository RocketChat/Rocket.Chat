---
'@rocket.chat/meteor': minor
---

Compresses responses of 1 KB or more from the REST API, incoming webhooks, federation, `/theme.css`, the OAuth routes and the server's other routes with gzip or deflate when the client accepts it, under the same rules as the pages and files the server already compressed, such as leaving alone a request that sends `x-no-compression`.
