---
'@rocket.chat/fuselage': minor
'@rocket.chat/meteor': patch
---

Renders the last components that still had stylesheets of their own through Tamagui frames: `Text`, `Stack`, `LinkButton`, `Chevron`, `AnimatedVisibility`, `Scrollable`, `Tile`, `PopoverSurface`, `Dropdown`, `Tooltip`, `SplitButton`, `Grid` and `GridItem`, `CardGrid`, `Card` and its parts, `CardGroup`, `Modal` and its parts, `ToastBar` and its parts, `Bubble`, `MessageGenericPreview` and its parts, the emoji of `MessageReactions`, `Slider`, `AudioPlayer` and `VideoPlayer`. The stylesheets of `AudioPlayer`, `Card`, `CardGrid`, `Dropdown`, `Grid`, `MessageReactions`, `Modal`, `SplitButton`, `Stack` and `Tile` are removed; the others keep only the rules a frame cannot write, such as keyframes, pseudo-elements and vendor scrollbars.

Adds:

- `Chevron` takes `align` (`center`, `start` or `middle`), which places the chevron in the line or the flex row around it, for a chevron that used `style` to do it.
- `Stack` takes the gaps `6` and `22`, off the spacing scale, which some screens set. Its gaps are typed as `StackGap`, which is exported.
- `AnimatedVisibility` gives its child a class per state, `rcx-animated-visibility--visible`, `--hiding` and `--unhiding`, in place of a generated class.

### Breaking for npm consumers

- These components no longer take `style`: `Text`, `Stack`, `LinkButton`, `Chevron`, `SplitButton`, `Grid`, `GridItem`, `CardGrid`, `Card` and its parts, `CardGroup`, `Modal` and its parts, `Bubble`, `MessageGenericPreview` and its parts, `MessageReactionEmoji`, `ToastBarProgress`, `Slider` and `AudioPlayer`. `Tile`, `Tooltip`, `PopoverSurface` and `DropdownDesktop` take only the keys of the `style` that `Position` writes to place them. Set the layout through a `className` or a wrapper, as with other Tamagui components.
- `Stack` takes only the gaps of `StackGap` (`x4` to `x40` on the spacing scale, their numeric equivalents, `6` and `22`), not every `gap` of `Box`.
- `textClassName`, `stackHostProps` and `stackStylingProps` are no longer exported: a `Text` or a `Stack` renders Tamagui's classes, which a build step cannot compute ahead.
- These theme hooks are no longer read: `--rcx-card-background-color`, `--rcx-card-color`, the `--rcx-message-generic-preview-*` colors (border, content background, context, description, icon background and title), `--rcx-modal-border-radius`, `--rcx-modal-container-margin`, `--rcx-modal-margin`, `--rcx-tile-border-radius`, `--rcx-toastbar-*` (background, border radius, error, progress bar background and success colors), `--rcx-tooltip-border-radius` and the dark and light background and text colors of `--rcx-tooltip-*`.
- The `rcx-*` classes of these components keep their names but no longer carry rules: the parts carry Tamagui's classes before their `rcx-*` classes, and their own rules are atomic classes, so a stylesheet that overrode a property of one of them through its `rcx-*` class may no longer win.
