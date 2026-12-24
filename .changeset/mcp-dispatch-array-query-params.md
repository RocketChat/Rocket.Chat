---
"@rocket.chat/meteor": patch
---

Fixes MCP `GET`/`DELETE` tool dispatch serializing array arguments as JSON strings (e.g. `status=["online"]`), which caused array filters such as `status` on `teams.members`, `dm.members`, and `rooms.membersOrderedByRole` to match no users.
