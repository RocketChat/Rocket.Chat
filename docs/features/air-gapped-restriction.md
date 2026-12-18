# Air-gapped restriction

A workspace must send usage statistics to Rocket.Chat or have an offline license. If it does neither, it becomes read-only.

Only an offline license (`information.offline: true`) lifts the restriction. FleetCommand sets this flag when it issues the license, so FleetCommand decides who can run air-gapped. All other workspaces, with or without a license, follow these rules:

| Days since the last statistics report | State |
| --- | --- |
| 0 to 2 | No action |
| 3 to 9 | Warning to the admins |
| 10 or more, or no report | Read-only |

`AirGappedRestriction` in `@rocket.chat/license` computes the state and writes it to the setting `Cloud_Workspace_AirGapped_Restrictions_Remaining_Days`. A v2 license becomes a v3 license with `offline: false`, so it must send statistics.

With an offline license, the server makes no call to Rocket.Chat Cloud. The manual workspace sync is the exception. The admin starts it, so the server tries the sync. If the sync fails, the server tells the admin that the workspace has an offline license.
