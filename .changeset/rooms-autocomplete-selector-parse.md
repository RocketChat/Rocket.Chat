---
"@rocket.chat/meteor": patch
---

Returns a 400 instead of a 500 when the `selector` query parameter of the autocomplete endpoints is not valid JSON. `rooms.autocomplete.adminRooms`, `rooms.autocomplete.channelAndPrivate`, `rooms.autocomplete.channelAndPrivate.withPagination` and `users.autocomplete` passed the raw value straight to `JSON.parse`, so a malformed `selector` threw an unhandled `SyntaxError`. The value is now parsed defensively and rejected with a client error.
