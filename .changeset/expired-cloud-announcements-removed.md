---
'@rocket.chat/meteor': patch
'@rocket.chat/core-services': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
---

Fixes expired cloud announcements piling up in the database month after month: each workspace sync now deletes the ones that expired more than a week ago, along with their dismissals
