---
'@rocket.chat/meteor': minor
---

Adds wildcards and exclusions to `SETTINGS_BLOCKED`, `SETTINGS_HIDDEN` and `SETTINGS_REQUIRED_ON_WIZARD`. Besides exact setting IDs, an entry can be `*` (every setting, including ones added in later releases), a prefix such as `LDAP_*`, or an exclusion starting with `!`, which wins over every other entry. Existing lists of IDs keep working as before.

- `SETTINGS_BLOCKED="*"` locks every setting in the admin, the REST API and apps; values then come only from `OVERWRITE_SETTING_<id>`.
- `SETTINGS_BLOCKED="*,!Site_Url,!Layout_*"` locks everything except the site URL and the layout settings.
- `SETTINGS_HIDDEN="Cloud_*"` hides the cloud settings.
