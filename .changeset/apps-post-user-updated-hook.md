---
'@rocket.chat/apps-engine': patch
---

Fixes the `IPostUserUpdated` event interface asking apps for the user-creation callback instead of `executePostUserUpdated`, the one the server calls when a user is updated
