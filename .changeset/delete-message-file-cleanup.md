---
"@rocket.chat/meteor": patch
---

Fixes `deleteMessage` leaving the upload referenced by `message.file._id` undeleted (or unhidden when `Message_KeepHistory` is enabled) when `message.files` is empty or omits `message.file._id`.
