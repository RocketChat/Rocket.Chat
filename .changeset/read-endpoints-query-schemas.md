---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Adds query schemas to `rooms.get`, `rooms.info`, `rooms.getDiscussions`, `dm.list`, `dm.list.everyone`, `dm.messages.others` (and their `im.*` aliases), `teams.list` and `teams.listAll`, so the API docs and MCP tools show their parameters.
