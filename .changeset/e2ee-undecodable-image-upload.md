---
'@rocket.chat/meteor': patch
---

Stops adding an undefined `image_dimensions` field to image attachments in end-to-end encrypted rooms when the image's dimensions couldn't be measured
