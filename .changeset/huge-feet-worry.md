---
'@rocket.chat/ddp-client': patch
'@rocket.chat/meteor': patch
---

Fixes end-to-end encrypted rooms opening as usable when the client can't decrypt the room key. The room now shows that the keys need to be updated, and lets a user with permission reset them. Fixes also a room that stays waiting when another member created the room key at the same time.
