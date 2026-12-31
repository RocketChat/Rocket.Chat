---
'@rocket.chat/fuselage': patch
---

Gives the listbox of `Options`, `Select`, `SelectFiltered`, `MultiSelect`, `PaginatedSelect`, `PaginatedMultiSelect` and `AutoComplete` the `aria-label` or `aria-labelledby` of the control, and moves the `aria-label` of the legacy selects from their wrapper to their button. `MultiSelect` now always links its combobox to the listbox it controls, and the legacy `Select` no longer renders a second, nested `listbox` role on the wrapper of `Options`.
