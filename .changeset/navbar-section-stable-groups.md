---
'@rocket.chat/fuselage': patch
---

Fixes `NavBarSection` remounting its groups when a group before them appears or disappears, which closed any menu open in a later group, such as the user menu.
