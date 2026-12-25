---
"@rocket.chat/meteor": patch
---

Fixes `POST /api/v1/emoji-custom.create` forwarding unvalidated multipart fields (such as `_id`, `previousName`, and `previousExtension`) to `insertOrUpdateEmoji`.
