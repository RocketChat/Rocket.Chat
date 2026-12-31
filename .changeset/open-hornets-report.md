---
'@rocket.chat/meteor': patch
---

Stops the user card from requesting the user's data, room membership and room roles again each time it opens for the same user within 10 seconds, and refreshes the card after membership changes made in the same client
