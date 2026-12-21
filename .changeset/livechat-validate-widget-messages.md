---
'@rocket.chat/livechat': patch
---

Fixes Livechat accepting commands from unrelated windows. The widget normalizes message arguments to JSON and only syncs visitor, iframe and custom field data to the popout.
