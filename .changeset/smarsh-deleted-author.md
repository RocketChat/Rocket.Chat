---
'@rocket.chat/meteor': patch
---

The Smarsh archive export no longer stops when it reaches a message whose author's account was deleted; that message is archived with the username stored on it and the configured missing-email address, and the export carries on with the rest of the room and the rooms after it.
