---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes `chat.getDiscussions` rejecting the `sort` query parameter that it reads.
