---
"@rocket.chat/meteor": patch
---

Returns a 400 instead of a 500 when the `selector` query parameter of the room autocomplete endpoints (`rooms.autocomplete.adminRooms`, `rooms.autocomplete.channelAndPrivate`, `rooms.autocomplete.channelAndPrivate.withPagination`) is not valid JSON. The raw value was passed straight to `JSON.parse`, so a malformed `selector` threw an unhandled `SyntaxError`; it is now parsed defensively and rejected with a client error, matching the guarded `JSON.parse` already used for the upload `content` field in the same module.
