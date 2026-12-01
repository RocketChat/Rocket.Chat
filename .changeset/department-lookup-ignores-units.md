---
'@rocket.chat/meteor': patch
'@rocket.chat/models': patch
---

Fixes omnichannel chats being assigned to a business unit instead of a department when an integration sends a department name that a business unit also uses; such chats were missing from the Current Chats department and unit filters
