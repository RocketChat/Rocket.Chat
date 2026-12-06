---
'@rocket.chat/meteor': minor
---

Adds `rooms.sendFile`, which uploads a file sent in a JSON body and posts it to a room in one request, and exposes it as the `post_rooms_sendFile` tool in the extended MCP tool set, so agents can send files. It stores and posts the file through the same code as `rooms.media` and `rooms.mediaConfirm`, with the same upload rules, and takes files of up to 10 MiB.
