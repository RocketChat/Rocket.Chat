---
'@rocket.chat/meteor': patch
---

Returns the already-saved message instead of `undefined` when `sendMessage` receives a duplicate `_id` matching the same sender and room, and recovers from concurrent duplicate-key (`E11000`) insert races without re-running post-save side effects. Rejects collisions belonging to a different sender or room with `error-not-allowed`.
