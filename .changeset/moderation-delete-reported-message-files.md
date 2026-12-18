---
'@rocket.chat/meteor': patch
---

Fixes moderation message deletion leaving behind uploads referenced in `message.files` (such as image thumbnails and multi-file attachments)
