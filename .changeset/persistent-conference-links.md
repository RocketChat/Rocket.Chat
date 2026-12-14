---
'@rocket.chat/meteor': minor
'@rocket.chat/core-services': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/i18n': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/ui-conference': minor
---

Adds conference links to the native video conference: a room can keep named links that open the same address every time, to start its conference or join the one already running. Creating, renaming and deleting a room's links takes the new `manage-conference-links` permission, held by room owners, moderators and admins; in a direct message, everyone in it manages its links too. The room header's video call button still starts a call, with a menu next to it to start one or open the room's calls panel, whose Links and History tabs hold the room's links and its call history; the call history leaves the room's kebab menu.
