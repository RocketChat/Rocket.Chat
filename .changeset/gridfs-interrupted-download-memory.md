---
'@rocket.chat/meteor': patch
---

Fixes server memory growing until a restart when files stored in GridFS are only partially downloaded, such as when a user seeks in a video or leaves a room while an image loads
