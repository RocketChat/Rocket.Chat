---
'@rocket.chat/meteor': patch
'@rocket.chat/tools': patch
'@rocket.chat/omnichannel-services': patch
---

Fixes omnichannel dashboards and transcript emails using the server's timezone instead of the user's when "Default timezone for reporting" is set to "User's current timezone" and the user's UTC offset is a fraction of an hour (such as +5:30 in India) or zero
