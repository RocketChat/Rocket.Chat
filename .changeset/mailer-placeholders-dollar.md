---
'@rocket.chat/meteor': patch
---

Fixes emails sent from Administration > Mailer changing user names that contain `$` sequences: `$$` became `$`, and `$&`, `` $` `` and `$'` pasted parts of the email body into the name
