---
'@rocket.chat/meteor': patch
---

Fixes `saveUserIdentity` converting omitted `name` or `username` values to the literal string `"undefined"`, which overwrote `VideoConference` and `CallHistory` user references and sent DM subscription updates with `name: "undefined"`.
