---
'@rocket.chat/meteor': patch
---

Fixes push and desktop notifications changing a mentioned user's full name when "Use real name" is on and the name contains `$` sequences: `$$` became `$`, and `$&`, `` $` `` and `$'` pasted parts of the message into the name
