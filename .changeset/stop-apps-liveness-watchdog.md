---
'@rocket.chat/apps': patch
---

Stops the apps liveness watchdog when an app subprocess is intentionally stopped or exits cleanly, preventing uninstalled, updated, or unloaded apps from being restarted as orphaned subprocesses.
