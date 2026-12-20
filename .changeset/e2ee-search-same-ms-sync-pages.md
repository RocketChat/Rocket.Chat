---
'@rocket.chat/meteor': patch
'@rocket.chat/models': patch
'@rocket.chat/model-typings': patch
---

Fixes `chat.syncMessages` pages that skipped messages updated or deleted in the same millisecond: the endpoint accepts compound `<ms>_<_id>` cursors, and orders deleted messages by deletion time. In the desktop app's local search of encrypted rooms, deleted messages and the names of removed files leave the index.
