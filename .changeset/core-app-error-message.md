---
'@rocket.chat/meteor': patch
---

Stops returning the message of an error thrown by a core app (such as the mention, video conference or banner apps) to the client: the error is logged and the response only says an internal error happened.
