---
'@rocket.chat/meteor': patch
---

Fixed an issue in `integrations.list` where searching for integrations whose names contain regex special characters returned no results due to double escaping of the search text.
