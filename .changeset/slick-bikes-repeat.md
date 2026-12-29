---
'@rocket.chat/ddp-client': patch
'@rocket.chat/meteor': patch
---

Fixes encrypted rooms that show as ready when the user cannot open the room key. The room now waits for the key. Fixes also a room that stays waiting when another member created the room key at the same time.
