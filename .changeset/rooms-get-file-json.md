---
'@rocket.chat/meteor': minor
---

Adds `rooms.getFile`, which returns a file sent to a room with its content in base64, for clients that can only read JSON. The same users who can download the file can read it, and it returns files of up to 3 MiB.
