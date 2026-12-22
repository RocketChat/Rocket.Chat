---
'@rocket.chat/meteor': patch
---

Fixes the `/login-token/:token` one-time login route sending `{ token }` instead of `{ loginToken }` and failing to redirect after a successful login.
