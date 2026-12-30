---
'@rocket.chat/apps': patch
---

Fixes `AppSlashCommandManager.unregisterCommands()` throwing a `TypeError` when an app has enabled or disabled a system slash command without modifying it.
