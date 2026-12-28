---
'@rocket.chat/meteor': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/ui-registration': patch
---

Adds the `users.resetPassword` endpoint, which the reset password page now uses. It sets a new password with the token of a password reset or enrollment email, checks it against the password policy, disconnects the sessions the user had open and logs the user in
