---
'@rocket.chat/meteor': patch
---

Fixes the calendar busy status staying active after an in-progress event is moved out of progress or marked as free through an update or import, by recalculating the status from the events still in progress



