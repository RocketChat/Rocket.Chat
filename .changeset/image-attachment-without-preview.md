---
'@rocket.chat/meteor': patch
---

Fixes image attachments that have no blurred preview, such as images received through the SMS omnichannel channel or uploads whose preview couldn't be generated, requesting an invalid `data:image/png;base64,undefined` background and logging `ERR_INVALID_URL` in the browser console
