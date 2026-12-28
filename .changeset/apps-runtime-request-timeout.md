---
'@rocket.chat/apps': patch
'@rocket.chat/meteor': patch
---

Fixes app requests hanging indefinitely when the host does not respond. App-to-host requests use `APPS_ENGINE_RUNTIME_TIMEOUT` (30 seconds by default) unless `APPS_ENGINE_BRIDGE_TIMEOUT` is set to a positive integer in milliseconds within the Node.js timer range. Timing out stops the app from waiting but does not cancel work already running on the host.
