---
'@rocket.chat/ddp-client': minor
---

Adds `createE2EE` to `@rocket.chat/ddp-client/e2ee`, the end-to-end encryption session of an account: it creates and unlocks the user's keys, exchanges the room keys with the other members, and encrypts and decrypts messages. The client provides the key storage and its rooms and subscriptions
