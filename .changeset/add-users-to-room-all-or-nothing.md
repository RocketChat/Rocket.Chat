---
'@rocket.chat/meteor': patch
---

Fixes inviting several users to a channel or group in one request (`channels.invite`, `groups.invite`) adding some of them even though the request failed because another listed user is banned from the room or doesn't exist
