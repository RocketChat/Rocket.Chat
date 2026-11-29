---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes `chat.syncMessages` answering with an empty success when `type` is sent without `next` or `previous`; it now fails with `error-cursor-required`.
