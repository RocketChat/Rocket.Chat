---
'@rocket.chat/fuselage-ui-kit': patch
'@rocket.chat/meteor': patch
---

Fixes UiKit checkboxes and toggle switches: they now uncheck, a group without initial options keeps several options checked instead of acting like a radio group, a submitted view receives every checked option instead of only the last one clicked, and a toggle switch group without initial options renders instead of failing
