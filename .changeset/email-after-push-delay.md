---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/i18n': minor
---

Adds the "Wait before emailing a user who got a push notification" setting (Email > Offline message). When a user with the mobile app gets a push notification for a message, the email about it waits the set number of minutes, up to 60, and is not sent if the user reads messages in any room in the meantime. The default of 0 keeps sending both at once
