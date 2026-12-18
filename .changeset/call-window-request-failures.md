---
'@rocket.chat/meteor': patch
'@rocket.chat/i18n': patch
'@rocket.chat/ui-conference': patch
---

Fixes the video conference window showing "Not authorized" or "Call not found" when a request failed without the server refusing it, such as a dropped connection or a rate limit. The window now says the call could not be started or joined, and offers to try again. A start the server refused says so without offering to try again. Opening a room by its id also stops showing "room not found" for a request that was rate limited or timed out.
