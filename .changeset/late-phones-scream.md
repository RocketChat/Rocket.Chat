---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/ddp-client': minor
'@rocket.chat/i18n': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/ui-contexts': minor
---

Adds post-quantum protection to the keys of end-to-end encrypted rooms in the web client. New rooms use it, and existing rooms change to it when a member with the new key opens them. The new setting `E2E_Enable_Post_Quantum` is on by default. Mobile apps cannot read these rooms until an update supports the new key format.
