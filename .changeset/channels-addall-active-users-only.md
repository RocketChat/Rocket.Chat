---
"@rocket.chat/meteor": patch
"@rocket.chat/rest-typings": patch
---

Fixes `channels.addAll` ignoring the `activeUsersOnly` parameter. The endpoint validates `activeUsersOnly` as a boolean, but the handler only recognized the string `'true'` or the number `1`, so a valid `activeUsersOnly: true` was treated as `false` and the endpoint always added every user. The handler now reads the boolean, and the `ChannelsAddAllProps` type matches the schema.
