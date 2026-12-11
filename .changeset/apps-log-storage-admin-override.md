---
'@rocket.chat/meteor': minor
'@rocket.chat/apps': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/core-services': minor
'@rocket.chat/i18n': minor
---

Lets a workspace admin choose which of an app's logs the server stores, from the app's Logs tab: all of them (the default), only errors, or none. The choice takes effect at once on every server instance without restarting the app, and survives app updates. The same setting is available through `GET` and `POST /api/apps/:id/log-storage`, which need the `manage-apps` permission.
