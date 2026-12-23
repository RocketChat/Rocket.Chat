---
'@rocket.chat/meteor': patch
---

Fixes old messages of an end-to-end encrypted room showing as impossible to decrypt after another member resets the room's encryption keys. Members who still have the previous key now keep reading those messages when they react to them or load older history, without reloading the page.
