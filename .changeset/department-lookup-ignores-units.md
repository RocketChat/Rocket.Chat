---
'@rocket.chat/meteor': patch
'@rocket.chat/models': patch
---

Fixes omnichannel chats being assigned to a business unit instead of a department when a department name is also used by a business unit (for example, through visitor registration, inquiries, SMS, offline messages, or integrations); such chats were missing from the Current Chats department and unit filters
