---
"@rocket.chat/omnichannel-services": patch
---

Fixes a concurrency slot leak in `OmnichannelTranscript.workOnPdf` where missing-user early returns or pre-`try` errors failed to decrement `currentJobNumber`.
