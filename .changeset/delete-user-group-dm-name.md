---
"@rocket.chat/meteor": patch
---

Fixes `deleteUser` leaving a deleted user's name in remaining members' group DM sidebar subscriptions because `updateGroupDMsName` ran after `userId` had already been pulled from `room.uids`.
