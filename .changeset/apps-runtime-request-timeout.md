---
'@rocket.chat/apps': patch
'@rocket.chat/meteor': patch
---

Fixes app calls hanging forever when Rocket.Chat never answers a request the app made: the request now fails after the configured apps runtime timeout (`APPS_ENGINE_RUNTIME_TIMEOUT`, 30 seconds by default), and pending requests no longer pile up in the app's process
