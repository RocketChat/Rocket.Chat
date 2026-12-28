---
'@rocket.chat/meteor': minor
---

Removes the `verifyEmail`, `createUser`, `changePassword`, `forgotPassword`, `getNewToken`, `removeOtherTokens` and `logoutAllClients` realtime API methods, which no Rocket.Chat client uses. Use the `users.verifyEmail`, `users.register`, `users.updateOwnBasicInfo`, `users.forgotPassword` and `users.removeOtherTokens` endpoints instead.
