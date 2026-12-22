---
'@rocket.chat/meteor': patch
'@rocket.chat/federation-matrix': patch
'@rocket.chat/core-services': patch
---

Fixes creating a federated direct message with a remote user who doesn't exist, or whose server can't be reached, leaving an empty room and a local record for that user behind; the error now shows while the direct message is being created and nothing is saved
