---
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
'@rocket.chat/meteor': patch
---

Fixes `channels.online` and `groups.online` listing users who were banned from the room, and makes both endpoints look up only the room's members instead of every online user in the workspace
