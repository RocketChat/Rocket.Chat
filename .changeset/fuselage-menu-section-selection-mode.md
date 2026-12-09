---
'@rocket.chat/fuselage': minor
---

`MenuSection` accepts its own `selectionMode`, `selectedKeys`, `defaultSelectedKeys`, `onSelectionChange` and `disallowEmptySelection`, so one menu can hold radios, checkboxes and plain commands side by side. A row in a section with `selectionMode='none'` is read as a plain command and closes the menu, even when the menu itself uses multiple selection. The arrow keys still move across every section, and the menu's `disabledKeys` still apply inside these sections. A section without a `selectionMode` follows the menu, as before.
