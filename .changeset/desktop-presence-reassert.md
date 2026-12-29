---
'@rocket.chat/meteor': patch
'@rocket.chat/desktop-api': minor
---

Fixes desktop app users who stayed away while active after a reconnection, by letting the desktop app report their current idle state instead of repeating the last one
