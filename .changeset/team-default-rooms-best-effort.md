---
'@rocket.chat/meteor': patch
'@rocket.chat/i18n': patch
---

Fixes adding a user to a team failing when the user cannot join one of the team's default rooms: the request now succeeds, the remaining members and their roles are still applied, and whoever added the user sees a message in the team's room listing the rooms the user could not be added to.
