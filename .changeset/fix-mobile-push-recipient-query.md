---
'@rocket.chat/meteor': patch
---

Fixes message notification recipient selection to query `mobilePushNotifications` and the `Accounts_Default_User_Preferences_pushNotifications` setting instead of the nonexistent `mobilePush` and `mobileNotifications` names, restoring dropped mobile-only push notifications and avoiding full-room recipient lookups for muted users on `@all`, `@here`, and direct messages.
