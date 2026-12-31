---
'@rocket.chat/meteor': patch
---

Fixes saving a team's settings failing with "already exists" when the team's display name differs from its handle, such as a team named with a space.
