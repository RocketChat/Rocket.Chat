---
"@rocket.chat/meteor": patch
---

Fixes `GET /api/v1/emoji-custom.list` ignoring `_updatedAt` when `updatedSince` is also provided, and ignoring `_id` for deleted emojis returned in `emojis.remove`.
