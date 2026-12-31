---
'@rocket.chat/meteor': patch
---

Ensures the `livechat.setUserStatusLivechat` callback runs only when `setUserStatusLivechat` or `setUserStatusLivechatIf` actually modifies the user document in the database (`modifiedCount > 0`).
