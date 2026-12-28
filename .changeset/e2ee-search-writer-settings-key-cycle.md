---
'@rocket.chat/meteor': patch
---

Fixes cases where the desktop app's local search of encrypted rooms kept an old version of a message, applied search settings from before a logout, or missed messages after another member reset the room key, a quick change of the chosen rooms, or a restart before a room key arrived.

After a room key reset, the other members of an encrypted room now load the old room keys again when they get the new key, also without local search, so messages from before the reset can be decrypted without a reload. The member who resets the key still needs a reload for that.
