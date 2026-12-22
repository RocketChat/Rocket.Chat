---
'@rocket.chat/meteor': patch
---

Fixes room bans being lifted without an explicit unban when the banned user leaves the room, is kicked from it or is added back through a team, a sync or an app
