# Reconfiguration restarts the listener only when a listener setting or the allow list changed

- **Status:** superseded by 0019
- **Date:** 2026-12
- **Scope:** `src/service/XMPPServerService.ts` (`reconfigure`, `scheduleRecheck`, `stopped`, `applyConfiguration`, `fingerprintOf`), `src/service/configuration.ts`

Supersedes [ADR 0013](0013-reconfigure-restarts-the-listener-only-for-listener-settings.md).

## Decision

- The service reads the `XMPP_Server_*` settings and the license on start and again on every
  `watch.settings` event for one of those keys and every `license.module` event for
  `federation`. While the feature is on and the license lacks `federation`, or a read
  fails, it also reads them again on a timer whose interval doubles up to a minute, since a
  `license.module` event can miss a service that is still starting. Reconfigurations are
  serialized: a burst of setting changes runs one `applyConfiguration` at a time. Stopping
  the service closes the server, waits for the reconfiguration in progress, and closes any
  server that reconfiguration started; none runs after it. Closing first fails the remote
  room joins that restoring MUC state has queued, and no join starts once stopping, so no
  room join waits on a peer during the stop. Peers hold it only while their streams close,
  all at once and each within 2 seconds; [s2s-connectivity R18](../specs/s2s-connectivity.md)
  sets that bound for outbound streams, and inbound streams close the same way.
- When the feature is disabled, unlicensed or has no domain, the server is stopped.
- A fingerprint of the settings only a new listener applies (domain, port, MUC subdomain,
  certificate, key and allow list) decides between a restart and a soft update. The allow
  list enters it as its set of lowercased entries, so reordering or re-casing it is not a
  change. A running server with an unchanged fingerprint only has its soft settings
  refreshed; otherwise it is stopped and started again, and MUC state is rebuilt.

## Why

Saving a settings page fires one event per changed key. Without serialization two overlapping
starts would race for the port; without the fingerprint every event would restart the
listener and drop every S2S session for a change the listener does not care about. The core
reads the allow list only when it is built, so a soft update cannot reach it.

### Alternatives rejected

- **Restart on every change.** Simple, but a presence toggle would disconnect every peer.
- **Debounce the events.** Hides the race rather than removing it, and picks an arbitrary
  delay.
- **Replace the allow list on the running core.** Keeps sessions up, but needs a core API to
  swap it and a rule for sessions already open with a domain just removed; a restart closes
  them.

## Consequences

- Any change to the allow list's entries drops every S2S session; peers reconnect with backoff
  on their side. Avoiding that means giving the core a way to replace the list live.
- Soft updates refresh the presence flag and the message-ID secret.
