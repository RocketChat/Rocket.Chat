---
'@rocket.chat/meteor': patch
---

Fixes `E2ERoom.shouldConvertSentMessages()` resolving the inverted `PAUSED` boolean (and bypassing the slash-command check) when encryption pause state is not yet initialized.
