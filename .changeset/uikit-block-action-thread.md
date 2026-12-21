---
'@rocket.chat/meteor': patch
---

Fixes message block interactions not telling the server which thread they came from, so an app's answer for a click inside a thread was dropped.
