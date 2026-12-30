---
'@rocket.chat/meteor': patch
'@rocket.chat/i18n': patch
---

Fixes adding users to a team's default rooms stopping at the first room or member that fails, both when adding users to a team and when setting a team room to auto-join: the remaining rooms and members are still added, failures are logged on the server, and whoever added the users is told which rooms they could not join and why.
