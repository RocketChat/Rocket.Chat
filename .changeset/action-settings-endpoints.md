---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/rest-typings': minor
---

Adds the `POST /api/v1/smtp.test`, `server.restart`, `oembedCache.clear`, `ircConnection.reset` and `slackbridgeChannelLinks.remove` endpoints, which the admin settings buttons now call, and removes the `sendSMTPTestEmail`, `restart_server`, `OEmbedCacheCleanup`, `resetIrcConnection` and `removeSlackBridgeChannelLinks` realtime methods they replace. `POST /api/v1/settings/:_id` no longer accepts `{ execute: true }`: call the endpoint the setting names instead
