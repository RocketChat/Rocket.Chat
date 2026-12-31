---
'@rocket.chat/apps': patch
---

Fixes an issue that caused creation bridges to return the string "undefined" to apps instead of throwing when they didn't have the permission to create an entity
