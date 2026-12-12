# Air-gapped restriction

A workspace must send usage statistics to Rocket.Chat, or have an offline license. If it does neither, it becomes read-only.

## Who is free of the restriction

Only a workspace with an offline license (`information.offline: true`). FleetCommand sets this flag when it issues the license, so FleetCommand decides who can run air-gapped, not the server.

All other workspaces follow the same rules, with or without a license:

| Days since the last statistics report | State |
| --- | --- |
| 0 to 2 | No action |
| 3 to 9 | Warning: a banner, and a rocket.cat message to the admins |
| 10 or more, or no report | Read-only |

## How the server computes it

- `AirGappedRestriction` in `@rocket.chat/license` computes the remaining days from the timestamp in the last stats token. The collector returns this token when the workspace sends statistics.
- The server computes the restriction again when the usage report cron runs, when the license validation runs, and when an admin removes the license.
- The result goes to the setting `Cloud_Workspace_AirGapped_Restrictions_Remaining_Days`: `-1` for an offline license, `0` for read-only, and the days left in all other cases.
- In read-only mode, the endpoints in `chat.ts` and `rooms.ts` that use `applyAirGappedRestrictionsValidation` fail with `restricted-workspace`. The client reads the setting in `useAirGappedRestriction` to show the banner and to block the composer.

## Edge case

A v2 license becomes a v3 license with `offline: false`. A workspace with a v2 license must send statistics.
