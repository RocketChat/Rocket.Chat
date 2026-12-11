---
'@rocket.chat/meteor': minor
'@rocket.chat/rest-typings': minor
---

Adds query schemas to `rooms.get`, `rooms.info`, `rooms.getDiscussions`, `dm.list`, `dm.list.everyone`, `dm.messages.others` (and their `im.*` aliases), `teams.list` and `teams.listAll`, so the API docs and MCP tools show their parameters.

These endpoints now check their query before they run. A request to `rooms.info` or `rooms.getDiscussions` without `roomId` or `roomName`, or to `dm.messages.others` without `roomId`, fails with `error-invalid-params`, and a `count` or `offset` that is not a non-negative integer is refused. The HTTP status stays 400. Unknown query keys are still accepted.
