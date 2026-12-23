---
'@rocket.chat/fuselage-ui-kit': patch
'@rocket.chat/meteor': patch
---

Fixes UI Kit `linear_scale` input and modal field errors:
- Clicking a scale point's number now selects it instead of sending an empty value.
- Changing a field clears the error the app returned for it, and a scale shows the selected point even while it has an error.
- Submitting a modal again clears the errors of the previous submit, so they no longer stay when the app accepts it and updates the view.
- A scale with `initialValue: 0` starts with 0 selected and submits it.
