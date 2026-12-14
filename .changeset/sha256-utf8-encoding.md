---
'@rocket.chat/sha256': patch
---

Fixes `SHA256` producing non-standard digests for strings containing non-BMP characters (such as emojis) by encoding input as UTF-8 instead of CESU-8
