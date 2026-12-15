---
'@rocket.chat/fuselage': minor
---

Renders `Stepper`, `StepperButton` and `StepperValue` through Tamagui frames. The group's fill is the new `button-background-secondary-translucent` color, and the value is a single `output` that holds its text without an inner `span`. A button that disables while it has the focus still hands the focus to the nearest enabled button of the group.

### Breaking for npm consumers

- `Stepper` takes a typed set of attributes (`id`, `className`, `ref`, `title`, `testID`, `aria-label`, `aria-labelledby`, `aria-describedby`, `data-*`, `onClick` and the capture-phase key and focus handlers) instead of every HTML attribute.
- `StepperValue` takes a typed set of attributes (`id`, `className`, `ref`, `title`, `testID`, `aria-live`, `data-*` and `onClick`) instead of every HTML attribute.
- `Stepper` no longer reads the `--rcx-stepper-background-color` or `--rcx-button-border-radius` theme hooks.
