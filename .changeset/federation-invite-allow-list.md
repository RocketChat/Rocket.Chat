---
'@rocket.chat/meteor': patch
'@rocket.chat/federation-matrix': patch
'@rocket.chat/core-services': patch
'@rocket.chat/i18n': patch
---

Fixes federation invites being sent to users whose domain isn't on the federation domain allow list. Creating a direct message or a room with them, adding them to a room and the `/invite` command are now refused before anything is created or sent, with a message saying the domain isn't allowed. Existing rooms and direct messages are not affected
