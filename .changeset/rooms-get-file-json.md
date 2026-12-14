---
'@rocket.chat/meteor': minor
---

Adds `rooms.getFile`, which returns a file sent to a room with its content in base64, for clients that can only read JSON, and exposes it as the `get_rooms_getFile` tool in the extended MCP tool set, so agents can read files. The same users who can download the file can read it, and it returns files of up to 3 MiB. Through MCP, an image comes back as an image the model can see, and a text file as its text.
