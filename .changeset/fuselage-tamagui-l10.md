---
'@rocket.chat/fuselage': minor
'@rocket.chat/meteor': patch
'@rocket.chat/ui-client': patch
'@rocket.chat/ui-composer': patch
---

Renders the input box and the components built on it through Tamagui frames: `InputBox`, `Input`, `InputBoxSkeleton`, the text inputs (`TextInput`, `TextAreaInput`, `PasswordInput`, `NumberInput`, `EmailInput`, `UrlInput`, `SearchInput`), `Options` and `OptionsPaginated`, the popup of `Menu`, `Select`, `SelectLegacy`, `SelectFiltered`, `AutoComplete`, `MultiSelect`, `MultiSelectFiltered`, `PaginatedSelectFiltered` and `PaginatedMultiSelectFiltered`. The stylesheets of these components are removed, except for the rules of the input box's placeholder and of the date and time pickers.

Adds:

- `Input` takes `undecorated`, which renders the field without the border, background and padding of an input box, for a field that sits inside a box of its own.
- `Item` takes `wrap`, which lets its slots wrap onto more lines, for a row whose last slot takes its full width, such as a menu item's description.
- `Chip` takes `capped`, which truncates the chip past 150px, for a row of chips whose labels can be long. The chips of the selected values of `PaginatedMultiSelectFiltered` use it.

### Breaking for npm consumers

- These components no longer take `style`: `InputBox`, `Input`, `InputBoxSkeleton`, the text inputs, `AutoComplete`, `Select`, `SelectLegacy`, `SelectFiltered`, `MultiSelect`, `MultiSelectFiltered` and the paginated selects. `Options`, `OptionsPaginated` and `OptionContainer` take only the keys of the `style` that `Position` writes to place them (`position`, `top`, `right`, `bottom`, `left`, `zIndex`, `opacity`, `visibility`, `overflowY` and `width`). Set the layout through a `className` or a wrapper, as with other Tamagui components.
- `Listbox` no longer takes `style` or the `Box` styling props (`width`, `color`, `size` and the like).
- These theme hooks are no longer read: `--rcx-input-border-radius` and every `--rcx-input-colors-*` hook (the default, hover, focus, active, disabled, placeholder and invalid colors of borders, backgrounds, text, carets, icons and focus shadows).
- The `rcx-select__chip`, `rcx-select__field`, `rcx-select__values`, `rcx-autocomplete__*`, `rcx-options` and `rcx-listbox` classes keep their names but no longer carry rules: the parts carry Tamagui's classes before their `rcx-*` classes, and their own rules are atomic classes, so a stylesheet that overrode a property of one of them through its `rcx-*` class may no longer win.
- The containers of the selects no longer render a `disabled` attribute on their `div`.
