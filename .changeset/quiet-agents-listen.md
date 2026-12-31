---
'@rocket.chat/meteor': patch
'@rocket.chat/ui-client': patch
---

Fixed omnichannel room custom fields being editable by users without the `edit-livechat-room-customfields` permission. The room edit form now shows them as disabled to users who can only view them, and `livechat/room.saveInfo` ignores them.
