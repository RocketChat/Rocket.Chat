---
"@rocket.chat/meteor": patch
---

Escapes the user-supplied `name` filter before building the MongoDB `$regex` in `channels.files`, `groups.files` and `im.files` / `dm.files`. The raw value was previously passed straight into `$regex`, allowing regex injection (matching files by arbitrary pattern) and a potential ReDoS through the file-list endpoints. It now goes through `escapeRegExp`, matching the other search endpoints (`custom-sounds.list`, `custom-user-status.list`, `emoji-custom.list`, `integrations.list`, `users.list`, `chat.search`, and others).
