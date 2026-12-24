---
'@rocket.chat/meteor': patch
'@rocket.chat/presence': patch
'@rocket.chat/core-services': patch
---

Fixes the calendar busy status staying active after an in-progress event is moved out of progress or marked as free through an update or import, by recalculating the status from the events still in progress. Presence claim writes are now conditional on the state they were computed from, so a recalculation cannot overwrite a newer manual status or clear a newer calendar claim.
