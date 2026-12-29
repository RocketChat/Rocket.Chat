---
'@rocket.chat/rest-typings': patch
'@rocket.chat/meteor': patch
---

Fixes the request body of `PUT /api/v1/livechat/priorities/:priorityId` in the generated API document, which declared a property named `required` instead of marking `name` and `reset` as required and made API importers report errors
