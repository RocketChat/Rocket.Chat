---
'@rocket.chat/meteor': patch
---

Fixes `chat.starMessage` and `chat.unStarMessage` reporting success for a message in a room the user has not joined, without starring or unstarring it. They now answer 403.
