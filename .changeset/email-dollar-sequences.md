---
'@rocket.chat/meteor': patch
---

Fixes emails, including offline message notifications, altering content that contains `$` sequences: `$$` became `$`, and `$&`, `` $` `` and `$'` pasted parts of the email template into the text
