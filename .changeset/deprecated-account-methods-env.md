---
'@rocket.chat/meteor': minor
---

Turns off the deprecated `verifyEmail`, `createUser`, `changePassword`, `forgotPassword`, `getNewToken`, `removeOtherTokens` and `logoutAllClients` realtime methods, which the web client no longer calls. Set `ENABLE_DEPRECATED_ACCOUNT_METHODS=true` to keep them until their removal in 10.0.0. `login`, `logout` and `resetPassword` stay on
