---
'@rocket.chat/meteor': patch
---

Fixes `chat.getMessage` answering a bare failure when the message does not exist. It now returns `error-message-not-found` with a reason.
