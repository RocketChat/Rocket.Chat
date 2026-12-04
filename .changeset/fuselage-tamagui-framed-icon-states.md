---
'@rocket.chat/fuselage': minor
---

Renders `FramedIcon` and the `States` parts with Tamagui frames whose values name tokens and theme keys of the Tamagui config: `States`, `StatesIcon`, `StatesTitle`, `StatesSubtitle`, `StatesSuggestion`, `StatesSuggestionText`, `StatesSuggestionList`, the text of `StatesSuggestionListItem` and `StatesLink`. Every `States` part but `StatesIcon` accepts `onPress`.

**Breaking for npm consumers**

- The `States` parts other than `StatesIcon` take a declared set of props instead of every HTML attribute: `children`, `className`, `id`, `title`, `role`, `tabIndex`, `ref`, `testID`, the declared ARIA attributes, `data-*`, `onPress`, the deprecated `onClick` alias and the pointer, keyboard and focus handlers a trigger or a tooltip hands an element. `StatesLink` also takes `href`, `target`, `rel` and `download`. Any other attribute, `style` included, no longer reaches the element.
- These theme hooks no longer reach `StatesIcon`: `--rcx-states-icons-color-success`, `--rcx-states-icons-color-danger`, `--rcx-states-icons-color-warning` and `--rcx-states-icons-color-primary`. The `rcx-states__suggestion-text-nomargin` class has no rule anymore.
- `FramedIcon` puts a consumer `className` after all of its own classes.
- The parts carry Tamagui's classes before their `rcx-*` classes, and their own rules are atomic classes: a stylesheet that overrode a property of one of them through its `rcx-*` class may no longer win.
