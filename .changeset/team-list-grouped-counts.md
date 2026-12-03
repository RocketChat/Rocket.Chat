---
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
'@rocket.chat/meteor': patch
---

Improves the performance of `teams.list` and `teams.listAll` by counting the rooms and members of every team on the page with one query per collection, instead of two queries per team
