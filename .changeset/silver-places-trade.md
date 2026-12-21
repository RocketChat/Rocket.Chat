---
'@rocket.chat/meteor': patch
---

Fixes inbound SMS messages with media that did not match the message format. The message file now records its format and size, so its image, audio or video attachment now shows the file size. When the media download fails, the "Attachment upload failed" attachment now carries only a title and a description.
