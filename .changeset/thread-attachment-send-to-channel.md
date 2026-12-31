---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes thread replies with file attachments ignoring the "Also send to channel" option: they now also show in the channel, like text-only replies. `rooms.mediaConfirm` accepts `tshow`.
