---
'@rocket.chat/meteor': patch
---

Fixes the desktop app's local search of encrypted rooms so that indexing keeps going after errors: an expired login or a request with no answer is tried again, one failing room no longer makes the whole index rebuild at each start, and local search stays off while an old index still needs its cleanup.
