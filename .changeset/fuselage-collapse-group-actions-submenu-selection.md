---
'@rocket.chat/fuselage': minor
---

`SidebarCollapseGroup` now renders its `actions` right after the group title, outside the button that collapses the group, with the menu at the end of the header. `MenuSubmenuTrigger` takes react-stately's selection props (`selectionMode`, `selectedKeys`, `defaultSelectedKeys`, `onSelectionChange`, `disallowEmptySelection`) and `disabledKeys` for the submenu it opens, so its items can be radio or checkbox items that announce which one is checked, and some of them can be disabled.
