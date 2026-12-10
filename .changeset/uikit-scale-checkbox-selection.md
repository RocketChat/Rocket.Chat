---
'@rocket.chat/fuselage-ui-kit': patch
'@rocket.chat/meteor': patch
---

Fixes UI Kit `linear_scale` and `checkbox` selection: clicking a scale point's number now selects it instead of sending an empty value, and a checkbox group without `initialOptions` keeps several options checked instead of acting like a radio group
