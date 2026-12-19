---
'@rocket.chat/meteor': patch
---

Fixes imported messages getting wrong mentions: the importer no longer changes longer user or channel names, email addresses, links or mentions on other servers, and no longer fails to import a message that mentions an id such as `c++`
