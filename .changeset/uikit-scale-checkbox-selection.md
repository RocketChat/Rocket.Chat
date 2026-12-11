---
'@rocket.chat/fuselage-ui-kit': patch
'@rocket.chat/meteor': patch
---

Fixes UI Kit `linear_scale` and `checkbox` input in messages and modals:
- Clicking a scale point's number now selects it instead of sending an empty value.
- A checkbox group without `initialOptions` keeps several options checked instead of acting like a radio group.
- A toggle switch group without `initialOptions` renders instead of failing with an error.
- A submitted modal now receives every checked option of a checkbox or toggle switch group, not only the last one clicked.
- Changing a field clears the error the app returned for it, and a scale shows the selected point even while it has an error.
- A scale with `initialValue: 0` starts with 0 selected and submits it.
