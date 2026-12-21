---
'@rocket.chat/fuselage': minor
---

Adds `MarkupList`, `MarkupListItem`, `MarkupQuote` and `MarkupHeading`, the lists, quotes and headings of rendered Markdown, which look the same wherever they render.

Breaking for npm consumers: the message body no longer styles raw `ul`, `ol`, `blockquote` and `h1` to `h4` children. Render these Markup components instead.
