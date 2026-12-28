---
'@rocket.chat/meteor': patch
'@rocket.chat/media-signaling': patch
'@rocket.chat/media-calls': patch
'@rocket.chat/models': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/ui-voip': patch
'@rocket.chat/i18n': patch
---

Fixes a voice call transfer to a target that can't be reached, such as a user that doesn't exist, showing a success message and dropping the call: the call now stays connected and the transfer dialog shows why the transfer failed
