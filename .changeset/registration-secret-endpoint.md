---
'@rocket.chat/meteor': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/ddp-client': minor
'@rocket.chat/ui-registration': patch
---

Adds the `users.checkRegistrationSecret` endpoint, which the registration page uses to check a secret registration URL. The `checkRegistrationSecretURL` realtime API method is removed.
