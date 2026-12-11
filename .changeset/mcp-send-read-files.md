---
'@rocket.chat/meteor': minor
---

Adds the `send_file` and `read_file` tools to the extended set of the MCP server, so agents can send a file to a room or thread in one call and read the files sent to rooms they can access. A file sent can have up to 10 MiB, or up to the workspace maximum file size when that is lower. A file read can have up to 3 MiB, and images come back as images and text files as text.
