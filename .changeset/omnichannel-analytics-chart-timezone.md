---
'@rocket.chat/meteor': patch
---

Fixes the Omnichannel analytics chart missing conversations in time zones with a half-hour or 45-minute offset, such as India and Nepal, and showing an extra day when the reporting time zone is not UTC. Hourly labels now end at the next hour, for example `9AM-10AM` instead of `9AM-9AM`
