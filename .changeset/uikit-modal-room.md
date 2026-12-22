---
'@rocket.chat/meteor': minor
---

Modals opened by an app now tell the server the room they were opened in on every block action, submit and close, so apps receive `room` for modal interactions as well.
