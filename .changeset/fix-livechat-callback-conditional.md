---
'@rocket.chat/meteor': patch
---

Ensures the `livechat.setUserStatusLivechat` callback and `notifyOnUserChange` inside `setUserStatusLivechat` and `setUserStatusLivechatIf` run only when `statusLivechat` actually changes instead of firing on repeated status updates where only `_updatedAt` changes.
