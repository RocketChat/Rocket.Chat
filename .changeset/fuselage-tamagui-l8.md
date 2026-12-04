---
'@rocket.chat/fuselage': minor
'@rocket.chat/meteor': patch
---

Renders the families built on `Item` that kept stylesheets of their own through Tamagui frames: `SidebarItem` and its parts, `SidebarLink`, `SidebarDivider`, `SidebarCollapseGroup` with `SidebarGroupTitle`, `ThreadMessage` and its parts, `MessageSystem` and its parts, `MessageReactions` and its parts, `MessageToolbar` with `MessageToolbarWrapper`, the message's side columns (`MessageLeftContainer`, `MessageContainerFixed`), `Option` and `OptionDescriptionBlock`, and the `Sidepanel` list and divider.

Adds:

- `Item` takes `variant='strong'` (the color of titles and labels) and `variant='primary'` (the new `status-font-on-primary` color).
- `ItemDescription` takes `fill`, which lets a description on a row line give up its width before the parts beside it.
- `ItemGroup` takes `insetBlock`, the space above its first row and below its last.
- `SidebarItemTimestamp` takes `highlighted`; set to `false`, the time keeps its resting color and weight in a highlighted row.

An `Option` with `variant='primary'` now reads in the `status-font-on-primary` color. Before, the rule named a color the theme did not have, and the option took the color of the text around it (black in every theme). A level-2 `SidebarItem` gets 12px of block padding on a coarse pointer, as other rows do; it kept 8px before.

### Breaking for npm consumers

- `SidebarItemTitle`, `SidebarItemContent` and `SidebarItemTimestamp` no longer take `unread`, and `SidebarItemIcon` no longer takes `highlighted`: set `highlighted` on the `SidebarItem` row, which applies the same color and weight to its title, icon, description and meta.
- `SidebarItemAction` and `SidebarListItem` are removed. Use an `IconButton` for the action and a `div` with `role='listitem'` for the list item.
- `SidebarCollapseGroup`, the `ThreadMessage` parts (`ThreadMessageContainer`, `ThreadMessageBody`, `ThreadMessageOrigin`), `MessageSystemBody`, `MessageReactions`, `MessageReaction`, `MessageReactionAction`, `MessageToolbarWrapper` and `OptionDescriptionBlock` take a typed set of attributes (`id`, `className`, `ref`, `role`, `title`, `tabIndex`, the ARIA attributes their contract names, `data-*` and the pointer, focus and key handlers) instead of every HTML attribute.
- `MessageLeftContainer` and `MessageContainerFixed` no longer take `variant`.
- These theme hooks are no longer read: `--rcx-sidebar-color-surface-default`, `--rcx-sidebar-color-surface-hover`, `--rcx-sidebar-color-surface-selected`, `--rcx-sidebar-color-font-default`, `--rcx-sidebar-color-font-active`, `--rcx-sidebar-color-stroke-extra-light`, `--rcx-sidebar-accordion-border-color`, `--rcx-sidebar-item-color-highlighted`, `--rcx-sidebar-link-color`, `--rcx-message-reaction-border-radius`, `--rcx-message-reaction-hover-border-color`, `--rcx-message-reaction-hover-background-color`, `--rcx-message-reaction-color`, `--rcx-message-reaction-border-color`, `--rcx-message-reaction-background-color`, `--rcx-message-toolbar-border-radius`, `--rcx-message-background-color-editing`, `--rcx-message-color-editing`, `--rcx-option-color-variant-success`, `--rcx-option-color-variant-danger`, `--rcx-option-color-variant-warning` and `--rcx-option-color-variant-primary`. `SidebarLink` no longer reads the `--rcx-link-*` hooks, which other links still do.
