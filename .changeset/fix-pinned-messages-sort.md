---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes `chat.getPinnedMessages` ignoring the `sort` query parameter; without it, pinned messages still come oldest first.
