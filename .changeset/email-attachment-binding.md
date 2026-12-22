---
'@rocket.chat/meteor': patch
---

Fixes the `/sendEmailAttachment` command emailing the files of any message: it now only applies to a message of the open room it runs in, and only for whoever sent the files or serves the room. The agent is told the files were sent only once the email was accepted.
