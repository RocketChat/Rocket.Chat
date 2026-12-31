---
'@rocket.chat/fuselage': patch
---

Sets the font of `MessageReaction`, `ThreadMessage`, `StatesSuggestion`, `StatesSuggestionList` and `ItemGroupHeader` on the parts that hold their text instead of on the element around them. They look the same, but text placed outside those parts no longer gets the font, and custom CSS that sets a font on the element around them no longer reaches the text.
