---
'@rocket.chat/meteor': patch
---

Fixes the MCP server advertising its read tools with an empty input schema: each `get_*` tool now lists the query parameters of its endpoint, with the required ones marked, and its description adds the endpoint's summary and notes, such as the permissions it requires
