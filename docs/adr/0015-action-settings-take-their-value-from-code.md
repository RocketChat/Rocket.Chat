# Action settings take their value from code on every boot

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** `apps/meteor/server/settings/SettingsRegistry.ts`, every setting with `type: 'action'`

## Decision

On boot, the settings registry writes the value in code over the stored `value` of an action setting when the two
differ. Every other setting keeps its stored value, as before.

An action setting's value is what its button runs: a Meteor method name, or `{ method, path }` for a REST endpoint.
Changing that value in code is how a button moves from a method to an endpoint, and upgraded workspaces pick the
change up on their next boot.

## Why

- The registry never wrote a stored `value` from code, and the check that decides whether a stored setting needs
  updating ignores `value` and `packageValue`. That protects what an admin chose, and action settings never needed
  more: no button's action changed after it shipped. Admins can't edit an action setting's value, so letting the code
  own it loses nothing.
- Removing Meteor's methods means moving the remaining settings buttons (`SMTP_Test_Button`, `Restart`,
  `API_Embed_clear_cache_now`, `IRC_Reset_Connection`, `SlackBridge_Remove_Channel_Links`) to endpoints. Each
  move is then a change to the setting's value in code, with no migration.

Rejected alternatives:

- **Have the clients read `packageValue` for action settings.** `packageValue` is already updated on boot, so the
  buttons would work without touching the registry. But it is "magic" behavior: for one setting type, clients would
  ignore `value` and read another field, so the stored `value` would no longer say what the button runs. It would
  also stay stale for anything else that reads it, such as `settings.get` or the REST settings endpoints.
- **A migration that rewrites the stored values.** Migrations only ship in major releases, and this fix and the
  buttons moving to endpoints land in minors. Every later change to an action would need another migration.

## Consequences

- An action setting's value in code, or its environment override, is the only source of truth. A value written to
  the database by hand is replaced on the next boot.
- An action setting whose stored value already matches the code is not written, so a boot with nothing to change makes
  no writes.
- Moving a settings button to an endpoint is a change to its value in code. The method it used to call can be
  deprecated in the same release, since no upgraded workspace still calls it from the button.
