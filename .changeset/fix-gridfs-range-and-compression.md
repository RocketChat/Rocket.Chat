---
'@rocket.chat/meteor': patch
---

Fixes partial GridFS downloads, including single-byte requests, by reading only the requested bytes. Keeps byte ranges uncompressed and avoids recompressing binary uploads when the client accepts the original file.
