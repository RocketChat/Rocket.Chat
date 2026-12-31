---
'@rocket.chat/meteor': patch
---

Fixes messages still being loaded when a room is closed coming back to it afterwards, which could leave a gap in its history when it was opened again
