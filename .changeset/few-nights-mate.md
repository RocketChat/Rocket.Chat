---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/ddp-client': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/rest-typings': minor
---

Adds `keys`, a list of the end-to-end encryption key pairs of a user by type, to the `e2e.fetchMyKeys`, `e2e.getUsersOfRoomWithoutKey`, `e2e.fetchUsersWaitingForGroupKey` and `e2e.setUserPublicAndPrivateKeys` endpoints. The only type is `rsa`. The `public_key` and `private_key` fields still work and are deprecated.
