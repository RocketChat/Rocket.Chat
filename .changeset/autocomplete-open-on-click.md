---
'@rocket.chat/fuselage': patch
'@rocket.chat/meteor': patch
---

Fixes the user select of an app's modal reopening its options right after a user is picked: `AutoComplete` now opens its options on a click or typing, no longer whenever its field gets focus.
