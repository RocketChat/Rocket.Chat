---
'@rocket.chat/meteor': patch
'@rocket.chat/model-typings': patch
---

Fixes every workspace sync rewriting and announcing again each cloud announcement it already had, and each one Cloud had already removed, which made every connected client reload them all every 12 hours
