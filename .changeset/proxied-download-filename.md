---
'@rocket.chat/meteor': patch
---

Fixes files downloaded through the Amazon S3 or Google Cloud Storage proxy being saved with percent-encoded names, such as `My%20report.pdf` instead of `My report.pdf`, in browsers like Firefox and Safari
