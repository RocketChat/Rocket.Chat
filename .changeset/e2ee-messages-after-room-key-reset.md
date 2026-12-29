---
'@rocket.chat/meteor': patch
---

Fixes messages of an encrypted room that stayed encrypted until a reload when they arrived after another member reset the room key and before the new key. A message that arrives, changes or is deleted while the client decrypts the waiting messages is no longer lost, undone or shown again.
