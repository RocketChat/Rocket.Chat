---
'@rocket.chat/fuselage': minor
'@rocket.chat/gazzodown': patch
---

Adds `MarkupTable`, `MarkupTableRow` and `MarkupTableCell`, on the web and in React Native, and renders Markdown tables with them on both: bordered cells, a shaded header row, every other row tinted, columns as wide as their content up to 324px, sideways scrolling when wider than the message, and 16px between a table and the text touching it (20px in React Native, where blocks already keep 4px apart)
