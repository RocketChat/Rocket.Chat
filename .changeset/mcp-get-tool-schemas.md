---
'@rocket.chat/meteor': patch
---

Fixes MCP tools for GET endpoints advertising only the first query parameter, so agents see every filter an endpoint accepts

Restores the per-variant GET tool names that 9.0.0 dropped, such as `get_users_info_by_userId` and `get_rooms_isMember_by_roomId_userId`. MCP clients that adopted the 9.0 names, such as `get_users_info`, must list the tools again.
