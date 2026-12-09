---
'@rocket.chat/meteor': patch
'@rocket.chat/models': patch
---

Fixes reads sent to secondary members ignoring the `readPreferenceTags` set in the MongoDB connection string
