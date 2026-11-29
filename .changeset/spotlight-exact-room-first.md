---
'@rocket.chat/meteor': patch
'@rocket.chat/models': patch
'@rocket.chat/model-typings': patch
---

Fixes the spotlight search never finding the room whose name matches the query exactly, so that room was dropped when five or more other rooms also matched: it now comes first
