---
'@rocket.chat/meteor': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
---

Fixes concurrent message reactions from different users overwriting each other by applying reaction additions and removals atomically on both messages and room last messages.
