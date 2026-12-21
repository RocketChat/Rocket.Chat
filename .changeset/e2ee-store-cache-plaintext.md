---
'@rocket.chat/meteor': patch
'@rocket.chat/ui-contexts': patch
---

Keeps decrypted last messages and drafts of end-to-end encrypted rooms out of the client's persistent cache. Restores the drafts after a reload with one request. Rewrites caches that older clients left on disk. Preserves server file-deletion markers only before decryption. Prevents startup rewrites and delayed saves from restoring cached records after logout.
