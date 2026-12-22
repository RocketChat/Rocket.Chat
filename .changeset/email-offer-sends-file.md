---
'@rocket.chat/meteor': patch
---

Fixes the email inbox "Send via Email as attachment" button, which since 6.10.0 posted `/sendEmailAttachment ...` as an agent message that was emailed to the customer, instead of sending the file. It now sends the file.
