---
'@rocket.chat/apps': patch
---

Fixes apps stopping `initialize` at the first slash command when they are enabled again after being disabled, which left settings, API endpoints and scheduler processors unregistered.
