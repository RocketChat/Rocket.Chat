---
'@rocket.chat/apps': patch
---

Fixes the interaction an app gets when a view is closed missing its trigger ID, so an answer built with the interaction responder in a close handler was ignored by the client.
