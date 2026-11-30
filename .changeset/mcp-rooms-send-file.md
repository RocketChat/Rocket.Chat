---
'@rocket.chat/meteor': minor
---

Adds the `rooms.sendFile` and `rooms.getFile` endpoints and exposes them as MCP tools when the extended MCP API is enabled, so agents can send a file to a room or thread in one call and read the files sent to rooms they can access. A file sent can have up to 10 MiB, or up to the workspace maximum file size when that is lower. A file read can have up to 3 MiB, and the MCP server returns images as images and text files as text.
