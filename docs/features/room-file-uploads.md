# Sending and reading files in rooms

## Overview

A user sends a file to a room in one of two ways. They differ only in how the server receives the file: both store it and post it through the same code, so every rule about uploads applies to both.

| Requests | Body | Used by |
| --- | --- | --- |
| `POST /api/v1/rooms.media/:rid`, then `POST /api/v1/rooms.mediaConfirm/:rid/:fileId` | `multipart/form-data`, then JSON | The web and mobile clients. Any size the workspace allows, and end-to-end encrypted files. |
| `POST /api/v1/rooms.sendFile` | JSON, with the content in base64 or as plain text | Clients that can only send JSON, such as the [MCP server](mcp-server.md#sending-files)'s tools. Files of up to 10 MiB. |

## How a file goes through

1. **Receiving.** This is the only step that differs. `rooms.media` streams the file part to a temporary file on disk. `rooms.sendFile` decodes the content of the JSON body in memory.
2. **Storing.** The workspace rules run first: uploads enabled, uploads in direct messages, the maximum file size, the accepted and blocked media types, encrypted files, and the apps' `IPreFileUpload` event. Then the file goes to the configured storage as a temporary upload, which expires after 24 hours unless a message posts it.
3. **Posting.** The description is checked against the maximum message size, the file is posted as a message with its attachments, and the upload stops being temporary. `rooms.mediaConfirm` does this in its own request, so a client can upload a file before the user writes the message. `rooms.sendFile` does it in the same request.

When posting fails after the file is stored, for example because the thread does not exist, the upload stays temporary and expires, as when a client abandons a `rooms.media` upload.

## Sending a file as JSON

`rooms.sendFile` takes the file in a JSON body: `rid`, `fileName` and `content`, and optionally `encoding`, `mimeType`, `msg`, `description` and `tmid`.

- **Size.** The router reads a JSON body whole into memory, base64 makes it a third larger, and the content is then held again as the decoded file. A multipart upload streams to disk instead. So a file sent as JSON can have at most 10 MiB, or the workspace maximum file size when that is lower; larger files go through `rooms.media`.
- **Content.** `content` is base64, in the standard alphabet with padding, unless `encoding` is `utf8`, which sends a text file as plain text. Text sent without `encoding` is rejected instead of being stored as a corrupt file, because the base64 decoder skips characters outside its alphabet without failing.
- **Media type.** `mimeType` is in lower case and without parameters, because the accepted and blocked media types are compared as written. When it is omitted, the type comes from the extension of `fileName`.
- **File name.** `fileName` has no path. A multipart upload drops the path of the file name it receives.

## Reading a file as JSON

A client that can download files reads them through the file route, `/file-upload/:id/:name`, which streams the bytes. `GET /api/v1/rooms.getFile?fileId=` returns the same file in a JSON body instead, for clients that can only read JSON, such as the [MCP server](mcp-server.md#reading-files)'s tools: `file` holds its `_id`, `name`, `type`, `size`, `rid` and the `url` to download it from, and `content` holds its bytes in base64.

- **Who can read it.** The same users who can download it. Both the file route and `rooms.getFile` ask `FileUpload.canUserAccessFile`, which follows `FileUpload_ProtectFiles`, `FileUpload_Restrict_to_room_members` and `FileUpload_Restrict_to_users_who_can_access_room`. The file route answers it for the user its request carries; `rooms.getFile` for the user the API authenticated, whatever way they signed in.
- **Size.** The file is read whole into memory and returned a third larger as base64, where the file route streams it. And the MCP server rejects a tool response over 5 MiB, which a 3 MiB file reaches once encoded. So a file read as JSON can have at most 3 MiB. For an image, the `files` of its message also list a thumbnail, which is smaller.
- **Encrypted files.** An end-to-end encrypted file is rejected with `error-file-encrypted`: the server holds only its ciphertext, which a client with the room key downloads through the file route.


| Layer | File |
| --- | --- |
| The endpoints | `apps/meteor/server/api/v1/rooms.ts` |
| Who can read a file | `FileUpload.canUserAccessFile` in `apps/meteor/server/lib/media/file-upload/lib/FileUpload.ts` |
| The file route | `apps/meteor/server/lib/media/file-upload/lib/requests.ts` |
| Storing a temporary upload | `apps/meteor/server/lib/media/file-upload/storeTemporaryUpload.ts` |
| Posting an upload as a message | `apps/meteor/server/lib/media/file-upload/postUploadAsMessage.ts` |
| Receiving a multipart upload | `apps/meteor/server/api/lib/MultipartUploadHandler.ts` |
| The upload rules | `FileUpload.validateFileUpload` in `apps/meteor/server/lib/media/file-upload/lib/FileUpload.ts` |
