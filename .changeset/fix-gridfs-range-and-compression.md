---
'@rocket.chat/meteor': patch
---

Fixes GridFS partial byte-range downloads (`Range` requests, including `bytes=0-0`) by seeking directly in MongoDB instead of streaming from byte 0 through `ExtractRange`, and skips redundant gzip/deflate compression on already-compressed binary and encrypted (`application/octet-stream`) uploads.
