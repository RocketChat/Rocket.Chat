---
"@rocket.chat/meteor": patch
"@rocket.chat/models": patch
"@rocket.chat/model-typings": patch
---

Fixes `POST /api/v1/moderation.user.deleteReportedMessages` deleting only the first page (default 50 messages) while hiding all message reports for the user. It now processes reported messages in batches and hides only open reports for messages deleted in each batch.
