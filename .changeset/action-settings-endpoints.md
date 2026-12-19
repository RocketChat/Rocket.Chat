---
'@rocket.chat/meteor': minor
---

Adds the `POST /api/v1/smtp.test`, `server.restart`, `oembedCache.clear`, `ircConnection.reset` and `slackbridgeChannelLinks.remove` endpoints, which the admin settings buttons now call, and removes the `sendSMTPTestEmail`, `restart_server`, `OEmbedCacheCleanup`, `resetIrcConnection` and `removeSlackBridgeChannelLinks` realtime methods they replace
