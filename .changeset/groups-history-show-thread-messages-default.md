---
"@rocket.chat/meteor": patch
"@rocket.chat/rest-typings": patch
---

Fixes `groups.history` defaulting `showThreadMessages` to `true`. It now defaults to `false`, matching `channels.history` and the DM history endpoint (and the documented default), so the same call returns the same messages regardless of room type. The `showThreadMessages` query parameter on `groups.history` is now also constrained to `'true' | 'false'`, like its sibling endpoints.
