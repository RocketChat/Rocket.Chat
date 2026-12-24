---
'@rocket.chat/meteor': patch
---

Fixes slash command previews, such as `/giphy`, sending a search on every keystroke, and showing an empty popup when the search finds nothing: the search now waits until typing pauses, repeats of a recent search are not sent again, and an empty search shows "No results found".
