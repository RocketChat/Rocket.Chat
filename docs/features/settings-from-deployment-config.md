# Settings from deployment config

A deployment can set, lock and hide workspace settings through environment variables, so that the values live in its configuration instead of the database. The variables are read once, when the server starts, and applied as each setting is registered.

## Setting a value

| Variable                 | Applies                                                                  |
| ------------------------ | ------------------------------------------------------------------------ |
| `OVERWRITE_SETTING_<id>` | on every start: the setting takes this value, whatever is stored         |
| `<id>`                   | only when the setting is first created; after that the stored value wins |

`<id>` is the setting ID, such as `Site_Url`. The value is converted to the setting's type (`true`/`false` for booleans, a number for numbers, JSON for lists). Both variables apply whether or not the setting is blocked.

While the server runs, a value set with `OVERWRITE_SETTING_<id>` can still change: through the admin if the setting is not blocked, or by the server itself (see below). The next start puts the configured value back.

## Lists of settings

Three variables take a list of setting or group IDs:

| Variable                      | A matching setting                                            |
| ----------------------------- | ------------------------------------------------------------- |
| `SETTINGS_BLOCKED`            | is read-only in the admin, the REST API and apps              |
| `SETTINGS_HIDDEN`             | is left out of the admin and of the settings sent to clients  |
| `SETTINGS_REQUIRED_ON_WIZARD` | is flagged `requiredOnWizard` in the settings sent to clients |

A list is comma-separated. Each entry is one of:

| Entry       | Matches                                                               |
| ----------- | --------------------------------------------------------------------- |
| `Site_Url`  | that ID only; IDs are case-sensitive                                  |
| `LDAP_*`    | every ID that starts with `LDAP_`                                     |
| `*`         | every setting and group, including the ones later releases add        |
| `!Site_Url` | removes what it matches from the list; `!Layout_*` takes a prefix too |

An exclusion wins over every other entry, wherever it appears in the list. A list of exclusions alone matches nothing. Spaces around entries and empty entries are ignored. A `*` anywhere but at the end is part of an ID, so it matches nothing.

```sh
# Lock every setting, including ones added in later releases
SETTINGS_BLOCKED="*"

# Lock every setting except the site URL and the layout settings
SETTINGS_BLOCKED="*,!Site_Url,!Layout_*"

# Hide the cloud settings from the admin
SETTINGS_HIDDEN="Cloud_*"
```

The flags are set again on every start, so removing an ID from a list unblocks or unhides that setting at the next start. A group takes its flags only when it is first created.

## What blocked means

A blocked setting cannot be changed by a person or a client: the admin shows it disabled, and the settings endpoints, the asset, Omnichannel appearance and integration endpoints, `licenses.add`, apps and the importer's temporary overrides leave it unchanged. Its value comes from the deployment config. Screens that edit settings through their own form, such as Omnichannel Appearance, don't show the lock yet: their fields look editable and saving reports success, but the server keeps the values.

The server itself still writes to blocked settings. Several features keep their state in settings: counters such as the Omnichannel guest number and the statistics counters, cloud registration, the license, the setup wizard state, the deployment fingerprint. Blocking those settings must not break the features.

## Locking down every setting

`SETTINGS_BLOCKED="*"` locks the admin completely. Every value that should differ from the default then needs an `OVERWRITE_SETTING_<id>`.

The setup wizard saves through the same endpoints as the admin, so on a new workspace it cannot save its answers, nor mark itself completed. Either configure what it would ask for and skip it:

```sh
SETTINGS_BLOCKED="*"
OVERWRITE_SETTING_Show_Setup_Wizard="completed"
OVERWRITE_SETTING_Organization_Name="Acme"
OVERWRITE_SETTING_Site_Url="https://chat.acme.com"
```

or leave the wizard's settings editable until it is done:

```sh
SETTINGS_BLOCKED="*,!Show_Setup_Wizard,!Organization_*,!Country,!Industry,!Size,!Register_Server,!Allow_Marketing_Emails,!Cloud_Service_Agree_PrivacyTerms"
```

Cloud registration stores the workspace credentials itself, so it works with every setting blocked. What it sends to the cloud (organization details, the privacy terms agreement) is read from settings, so configure those through the deployment config too.
