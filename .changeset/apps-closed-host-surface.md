---
'@rocket.chat/apps': patch
---

Restricts an app to the host methods that the apps contract declares: the server now refuses any other call from the app's process, instead of running the matching internal method by name
