---
'@rocket.chat/meteor': patch
'@rocket.chat/cron': patch
---

Fixes business hour cron jobs for old opening and closing times staying in `rocketchat_cron` on workspaces with more than one instance. Every business hour job is now removed before the current ones are created, which also clears the leftover jobs the next time the server starts.
