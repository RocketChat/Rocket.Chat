---
'@rocket.chat/meteor': patch
---

Fixes an issue where sending a message with `tmid: null` (or other explicit `null` optional fields) via `chat.sendMessage` caused the message to not appear in room history.
