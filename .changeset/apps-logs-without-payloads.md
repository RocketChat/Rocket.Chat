---
'@rocket.chat/apps': patch
---

Stops app logs from storing conversation content the app never logged itself: the entries the apps runtime adds for each call now record which method, endpoint or slash command ran and whether it failed, but no longer the message an event handler returned, the arguments typed into a slash command, or the body of a request to an app endpoint.
