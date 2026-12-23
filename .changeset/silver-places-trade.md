---
'@rocket.chat/meteor': patch
'@rocket.chat/core-typings': patch
---

Fixes inbound SMS messages with media that did not match the message format. The message file now records its size, and its format when it is an image, so its image, audio or video attachment now shows the file size. When the media download fails, the "Attachment upload failed" attachment now carries only a title and a description. The message format also accepts files saved without a format or a size.
