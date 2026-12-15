---
'@rocket.chat/apps': patch
---

Fixes the app runtime returning the string "undefined" as the id of a message, livechat message, room, discussion, video conference or user when the host created nothing. The call now throws.
