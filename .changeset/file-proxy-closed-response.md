---
'@rocket.chat/meteor': patch
---

Fixes the Amazon S3 and Google Cloud Storage file proxy logging `ERR_STREAM_UNABLE_TO_PIPE` and `Parse Error: User callback error` as uncaught exceptions, and keeping the connection to the storage open, when a client leaves before the storage answers. The proxy now also answers 500 instead of throwing when the storage cannot be reached.
