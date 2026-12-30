---
"@rocket.chat/meteor": patch
---

Fixes `POST /api/v1/login` returning HTTP 500 instead of HTTP 401 when login options fail schema validation (e.g., empty `user`, `username`, `email`, `id`, `code`, or passwords exceeding 256 characters).
