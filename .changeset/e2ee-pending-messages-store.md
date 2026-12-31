---
'@rocket.chat/meteor': patch
---

Fixes messages that arrived, were edited or were deleted while the pending messages of an end-to-end encrypted room were being decrypted getting lost, reverted or brought back
