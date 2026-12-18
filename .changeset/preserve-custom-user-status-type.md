---
"@rocket.chat/meteor": patch
---

Fixes an issue where `POST /api/v1/custom-user-status.update` overwrote existing `statusType` with `""` when `statusType` was omitted or `null`, and ensures `UserStatuses` skips invalid `statusType` values instead of throwing.

