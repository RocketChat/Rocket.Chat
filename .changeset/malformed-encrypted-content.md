---
'@rocket.chat/meteor': patch
---

Fixes a malformed encrypted message keeping the other messages of an end-to-end encrypted room from being decrypted, and a malformed suggested room key not being refused.
