---
'@rocket.chat/meteor': patch
---

The Smarsh archive email now carries the files it counts in its subject. They were read from the upload store and then never passed to the mailer, so the archive arrived without them.
