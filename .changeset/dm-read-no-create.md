---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes `dm.messages`, `dm.files`, `dm.members`, `dm.counters` and `dm.history` (and their `im.*` aliases) creating a direct message when none existed, so that they now fail with `invalid-channel` instead.
