---
'@rocket.chat/fuselage': minor
---

Renders `Accordion` and `AccordionItem` with Tamagui frames whose values name tokens and theme keys.

**Breaking for npm consumers**

- `Accordion` and `AccordionItem` no longer accept arbitrary HTML attributes or `style`. Besides their own props they take `id`, `className`, `ref`, `testID`, `data-*`, and the `aria-label`, `aria-labelledby`, `aria-describedby` and `aria-hidden` attributes; `Accordion` also takes `title`. Other `aria-*` attributes, such as `aria-controls` and `aria-live`, are no longer accepted.
- The `rcx-accordion*` classes are not a public contract.
