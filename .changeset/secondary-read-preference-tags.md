---
'@rocket.chat/meteor': patch
'@rocket.chat/models': patch
---

Fixes reads sent to secondary members (statistics, analytics, sessions, message search, user and room search, video conference history) ignoring the `readPreferenceTags` set in the MongoDB connection string
