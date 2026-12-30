---
'@rocket.chat/meteor': patch
---

Fixes the server slowing down, and its health check timing out, after a workspace sync that sends many cloud announcements, by having each web client reload the announcements once per sync instead of once per announcement
