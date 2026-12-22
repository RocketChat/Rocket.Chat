---
'@rocket.chat/meteor': patch
'@rocket.chat/i18n': patch
---

Fixes a user banned from a team's default room getting back into it by joining the team again. Whoever adds a user to a team now sees a message in the team's main room when the user cannot join a default room. The message lists the rooms and the known reasons.
