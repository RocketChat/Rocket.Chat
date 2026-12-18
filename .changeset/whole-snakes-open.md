---
"@rocket.chat/meteor": patch
---

Fixed an issue where login attempts failed validation when `connection.clientAddress` was `null` behind certain reverse proxy configurations.
