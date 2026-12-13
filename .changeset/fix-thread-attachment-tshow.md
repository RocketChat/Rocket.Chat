---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes thread replies with file attachments ignoring the "Also send to channel" option by forwarding `tshow` when confirming uploads and allowing `tshow` in the `rooms.mediaConfirm` endpoint validation and REST typings.
