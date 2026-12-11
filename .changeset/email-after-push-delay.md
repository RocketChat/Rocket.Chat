---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/i18n': minor
---

Adds the "Delay the email when a push notification is sent" setting (Email > Offline message). When Rocket.Chat sends a push notification about a message to a user's mobile app, the email about the same message waits until the set number of minutes, up to 60, have passed since the message's notifications were queued, whether or not the push notification reaches the phone. If the push notification itself goes out later than that, the email goes out with it. The email is not sent if the user reads messages in any room in the meantime. The default of 0 keeps sending both at once.
