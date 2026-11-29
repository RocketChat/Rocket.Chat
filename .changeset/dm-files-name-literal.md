---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes `dm.files`, `im.files`, `channels.files` and `groups.files` treating the `name` filter as a regular expression instead of a literal, case-insensitive substring match
