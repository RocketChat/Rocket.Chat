---
'@rocket.chat/apps': patch
'@rocket.chat/meteor': patch
---

Fixes app requests hanging indefinitely when the host does not respond. Both processes use `APPS_ENGINE_RUNTIME_TIMEOUT` (30 seconds by default). Set `APPS_ENGINE_BRIDGE_TIMEOUT` to extend the wait for app-to-host requests. Shorter overrides are ignored. Both settings accept integer milliseconds from 1 to 2,147,483,647. Invalid runtime values use the default, and invalid bridge values use the runtime timeout. Timing out does not cancel work already running on the host.
