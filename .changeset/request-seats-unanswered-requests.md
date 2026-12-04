---
'@rocket.chat/meteor': patch
---

Fixes the request seats and manage subscription links leaving the request unanswered, and crashing the server when it is set to exit on unhandled rejections, for a malformed query or session cookie or when looking up the workspace or the checkout fails
