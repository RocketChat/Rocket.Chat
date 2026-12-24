---
'@rocket.chat/meteor': patch
'@rocket.chat/cron': patch
---

Fixed business hour cron jobs for old opening and closing times staying in `rocketchat_cron` on workspaces with more than one instance. Saving or removing business hours, or disabling or archiving a department linked to them, removed only the jobs that the instance handling the request had created, so the jobs created by the other instances kept running. Every business hour job is now removed before the current ones are created, which also clears the leftover jobs the next time the server starts.
