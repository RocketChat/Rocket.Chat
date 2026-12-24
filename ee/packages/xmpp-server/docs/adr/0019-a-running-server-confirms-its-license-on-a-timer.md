# A running server confirms its license on a timer

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** `src/service/XMPPServerService.ts` (`reconfigure`, `scheduleRecheck`, `checkLicense`, `stopped`, `applyConfiguration`, `fingerprintOf`), `src/service/configuration.ts`

Supersedes [ADR 0017](0017-reconfigure-restarts-the-listener-for-listener-settings-and-the-allow-list.md).

## Decision

- The rules of ADR 0017 stand, with the `xmpp-federation` module in place of `federation`:
  what triggers a reconfiguration, how they are serialized, how a stop proceeds, and the
  fingerprint that decides between a restart and a soft update.
- In addition, while the server runs, the service asks for the license every 30 seconds. Two
  answers in a row without the module stop the server at once, then run a reconfiguration.
  This stop does not wait for its turn among the reconfigurations, since one that is rejoining
  remote rooms can take minutes.
- For a minute after a `license.module` event the service also reads its whole configuration
  again, at growing intervals.
- Only an explicit "no" counts. A license that cannot be read, because Rocket.Chat is down or
  restarting, leaves the server running.

## Why

Rocket.Chat broadcasts `license.module` when a module goes from granted to not granted within
one process. A Rocket.Chat that starts without the module never had it, so it announces
nothing, and a service that outlived the restart kept listening without a license until it
was restarted itself.

Rocket.Chat announces a gained module before its settings show their licensed values. A
service that read them only once, on the event, could find XMPP switched off and stay stopped.

### Alternatives rejected

- **Stop on the first answer without the module.** Rocket.Chat joins the broker before it
  applies its license, so a check in that window would drop every S2S session on an ordinary
  restart.
- **Broadcast the whole license state when Rocket.Chat starts.** Adds an event every service
  would receive to solve a problem one has, and it can still be missed.
- **Run a full reconfiguration on the timer.** Reads ten settings to learn one fact.

## Consequences

- A module lost while Rocket.Chat was down stops the server within about a minute of
  Rocket.Chat being back.
- One license call every 30 seconds for as long as the server runs.
