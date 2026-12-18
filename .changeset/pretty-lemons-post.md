---
'@rocket.chat/meteor': minor
'@rocket.chat/license': minor
'@rocket.chat/i18n': minor
---

Lifts the air-gapped restriction only for offline licenses. Other licenses get the same rules as a workspace without a license. The workspace sync and the read-only notices now say when the cause is an air-gapped workspace. The manual workspace sync now contacts Rocket.Chat Cloud when the workspace has an offline license, and says so when it fails.
