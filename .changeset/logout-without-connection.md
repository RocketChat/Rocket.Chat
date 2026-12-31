---
'@rocket.chat/meteor': patch
---

Fixes signing out without a connection, which now ends the session right away and removes the login token on the server
