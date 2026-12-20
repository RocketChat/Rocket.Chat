---
'@rocket.chat/meteor': patch
---

Fixes cases where the desktop app's local search of encrypted rooms kept an old version of a message, applied search settings from before a logout, or missed messages after a room key reset, a quick change of the chosen rooms, or a restart before a room key arrived.
