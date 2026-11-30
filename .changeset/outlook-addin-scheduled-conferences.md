---
'@rocket.chat/meteor': minor
'@rocket.chat/core-services': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/i18n': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/pexip': minor
---

Adds conference scheduling for calendar add-ins: a booking picks a profile (audio or video, with or without SIP dial-in, each gated by its own permission) and the invitees who host alongside the requester, and returns a link, and for dial-in profiles a reserved SIP number, that start a Pexip conference whenever someone first reaches them, again after each one ends.
