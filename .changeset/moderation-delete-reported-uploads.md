---
'@rocket.chat/meteor': patch
---

Fixes deleting reported messages leaving the extra uploads of a message behind: the moderation cleanup collected the files of a message into a list that was never used, so only the single-file case was hidden or deleted
