---
'@rocket.chat/meteor': patch
---

Fixes UiKit interactions, those of apps and of core apps alike, not being rate limited: the limiter was registered after their routes. They are now limited per user, or per visitor.
