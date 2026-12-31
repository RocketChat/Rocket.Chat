---
'@rocket.chat/meteor': patch
---

Fixes the request for a missing room key in end-to-end encrypted rooms never reaching the other members, which could leave the room waiting for the key forever.
