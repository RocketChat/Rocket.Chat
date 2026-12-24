---
status: implemented
standards: []
adrs: [0002, 0004, 0012, 0019]
code:
  [
    src/config.ts,
    src/service/configuration.ts,
    src/service/XMPPServerService.ts,
    ee/apps/xmpp-server-service/src/service.ts,
    apps/meteor/server/settings/federation-service.ts,
    apps/meteor/server/services/federation/utils.ts,
    apps/meteor/server/services/messages/service.ts,
    apps/meteor/server/services/messages/hooks/BeforeFederationActions.ts,
    apps/meteor/server/services/room/hooks/BeforeFederationActions.ts,
    apps/meteor/server/lib/rooms/removeUserFromRoom.ts,
    apps/meteor/server/lib/messages/processWebhookMessage.ts,
    apps/meteor/server/lib/messages/updateMessage.ts,
    apps/meteor/server/lib/messaging/pins/pinMessage.ts,
    apps/meteor/server/meteor-methods/messages/createDiscussion.ts,
    apps/meteor/client/cachedStores/PublicSettingsCachedStore.ts,
    apps/meteor/client/views/room/composer/ComposerXMPPOff.tsx,
  ]
tests:
  [
    src/XMPPServer.spec.ts,
    tests/integration/service-observer.spec.ts,
    tests/integration/lifecycle.spec.ts,
    tests/integration/service-hosted-room-membership.spec.ts,
    tests/integration/chat-states.spec.ts,
    tests/end-to-end/connectivity.spec.ts,
    tests/end-to-end/hosted-muc.spec.ts,
    apps/meteor/server/services/federation/utils.test.ts,
    apps/meteor/server/services/messages/hooks/BeforeFederationActions.test.ts,
    apps/meteor/server/services/room/hooks/BeforeFederationActions.test.ts,
    apps/meteor/server/services/messages/service.test.ts,
    apps/meteor/server/lib/messages/deleteMessage.test.ts,
    apps/meteor/server/lib/messages/processWebhookMessage.test.ts,
    apps/meteor/server/lib/messages/updateMessage.test.ts,
    apps/meteor/server/lib/messaging/pins/pinMessage.test.ts,
    apps/meteor/server/meteor-methods/messages/createDiscussion.test.ts,
    apps/meteor/server/lib/rooms/removeUserFromRoom.test.ts,
    apps/meteor/server/services/team/service.test.ts,
    apps/meteor/ee/server/lib/ldap/EEManager.test.ts,
    apps/meteor/client/cachedStores/PublicSettingsCachedStore.spec.ts,
    apps/meteor/client/views/room/composer/ComposerContainer.spec.tsx,
    apps/meteor/client/views/room/composer/ComposerXMPPOff.spec.tsx,
  ]
---

# Spec: Configuration and lifecycle

## Summary

How the server is switched on, configured, reconfigured and switched off, and what the
microservice exposes to operate it. Settings live in Rocket.Chat; the service reads them over
the broker and keeps the listener in line with them.

## Motivation

An administrator must be able to enable the feature, change its domain or certificate and
restrict peers without touching the microservice, and the microservice must be observable
under load.

## Behaviour

**Settings**

- **R1** The configuration is read from the `XMPP_Server_*` settings listed in
  [operations.md](../operations.md#admin-settings) and from the license.
- **R2** The server is enabled only when the license has the `xmpp-federation` module and
  `XMPP_Server_Enabled` is on and `XMPP_Server_Domain` is a valid domain; a blank or
  malformed one counts as unset. Otherwise it is stopped, and Rocket.Chat treats XMPP as
  off: it neither offers XMPP rooms nor takes typed JIDs as XMPP users. The `federation`
  module covers Matrix federation only and does not enable the server.
- **R3** TLS is required when both certificate and key are set. With either missing, the
  server starts without STARTTLS ([ADR 0004](../adr/0004-starttls-required-sasl-external-preferred-dialback-fallback.md)).
- **R4** The allow list is the comma-separated setting, entries trimmed and lowercased, empty
  and repeated entries dropped; an empty list allows every domain.

**Lifecycle**

- **R5** The service applies its configuration on start and again on every `watch.settings`
  event for an `XMPP_Server_*` key and every `license.module` event for
  `xmpp-federation`.
  Applications are serialized ([ADR 0019](../adr/0019-a-running-server-confirms-its-license-on-a-timer.md)).
- **R6** A change to the domain, port, MUC subdomain, certificate, key or the entries of the
  allow list stops the server and starts a new one; reordering, re-casing or repeating
  entries is not a change. Any other change to a running server is applied without a restart.
- **R7** After the listener is up, hosted rooms are registered and remote rooms rejoined from
  the database. A failure in that step is logged and does not stop the listener
  ([ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)).
- **R8** Disabling the feature or stopping the service closes the listener and every S2S
  connection. Stopping starts no further remote-room rejoin, and fails any rejoin still
  waiting for its S2S connection.
- **R9** Inbound handlers run detached from the stanza that triggered them; a handler
  failure is logged and never closes the stream.
- **R14** While `XMPP_Server_Enabled` is on and the license lacks the `xmpp-federation` module,
  or while the settings or the license cannot be read, the service keeps reading them
  again, at intervals that grow to at most a minute. A license installed while the service
  is still starting, whose `license.module` event does not reach it, enables the server
  within a minute. It also reads them again for a minute after a `license.module` event for
  `xmpp-federation`, which Rocket.Chat sends before its settings show their licensed values.
  Once the service has stopped it reads nothing more and starts no server.
- **R15** While the server runs, the service checks every 30 seconds that the license still
  has the `xmpp-federation` module, and stops the server when two checks in a row find it
  missing. This covers a module lost while Rocket.Chat was down, which no `license.module`
  event announces. A single miss stops nothing, since Rocket.Chat answers before it has
  loaded its license when it starts; a check that cannot read the license counts as neither.
  Stopping does not wait for remote rooms still being rejoined (R7), and rejoins no more of them.
- **R16** While Rocket.Chat treats XMPP as off (R2), whatever the reason, every room federated
  over XMPP is read-only, as a Matrix room is while Matrix federation is off: posting, editing,
  pinning, reacting, deleting a message, starting a discussion, leaving, removing a member, and
  changing the name or topic are refused with `error-xmpp-federation-disabled`. A refused edit
  or unpin saves nothing in the message history. Leaving a team, or removing a user from it,
  changes nothing when the team's own room or a channel selected along with it is one of these
  rooms: the user stays in the team and in every channel. A webhook that posts to several rooms
  sends to none of them when one is refused, unless it asks for a response per room. A notice
  takes the place of the message box and says whether the license or the setting is the reason;
  a missing or malformed domain shows no notice, only the refusal. The room is writable
  again once XMPP is on. A client follows a license change on its next load, and an open one
  within seconds, except when a V2 license is added, which Rocket.Chat does not announce to
  clients. A message posted before the room became read-only and not sent stays unsent. One
  being saved as XMPP goes off can still be sent, until the server stops. What a
  remote user sends is still accepted, since the server can run for up to a minute after the
  license is lost (R15) and a peer does not send a refused message again. Losing access always
  takes effect, even while XMPP is off: a user whom LDAP channel or team sync removes is removed
  at once, and once XMPP is on again is neither an occupant of the hosted room nor rejoined to
  the remote one ([remote-muc R4](remote-muc.md)). An app can still refuse such a removal, as it
  can in any room, and while ABAC is on, team sync removes a user from no team, XMPP or not,
  unless it also has a team to add them to. Banning is not refused either: it is a security
  action that lets an administrator remove someone urgently, and in a hosted room the ban applies
  once XMPP is on again ([hosted-muc R4, R20](hosted-muc.md)). A service that is down while XMPP
  is on does not make the rooms read-only.

**Microservice**

- **R10** `XMPP_DECODE_ONLY=true` parses, routes and answers at the protocol level but
  forwards nothing to Rocket.Chat, admits every hosted-room join and requests no history on
  remote-room joins.
- **R11** `XMPP_DNS_OVERRIDES` replaces resolution for the listed domains only.
- **R12** `LOG_LEVEL` sets the process log level; `debug` logs every inbound event.
- **R13** `/stats` and `/metrics` on `PORT` report decoded events by type, handler
  in-flight/completed/failed counts and latency, event-loop lag and memory, as described in
  [operations.md](../operations.md#observability).

## Design

`readXMPPServerConfiguration` builds a plain configuration from a settings getter and the
license flag; `applyConfiguration` compares a fingerprint of the listener settings to decide
between restart and soft update; `toCoreConfig` maps the configuration to the core's
`XMPPServerConfig`, adding the `authorizeMucJoin` and `authorizeUserDisco` delegates unless
in decode-only mode. The microservice entrypoint in
`ee/apps/xmpp-server-service/src/service.ts` constructs the service with the observer that
feeds `/stats`.

## Out of scope

- A deny list: the core supports `deniedDomains`, no setting exposes it.
- Binding to a specific address or an ephemeral port: the service always binds `0.0.0.0`
  and the configured port.
- Persisting the dialback secret across restarts.
- Running more than one instance per domain.
- Inbound back-pressure: there is no queue and no concurrency limit on handlers. Part of
  [scale-and-availability](../intents/scale-and-availability.md).

## Known defects

None.

## Open questions

- **Q1** Should a missing certificate refuse to start instead of degrading to cleartext? See
  [ADR 0004](../adr/0004-starttls-required-sasl-external-preferred-dialback-fallback.md).
- **Q2** Should the dialback secret be a setting, so verifications survive a restart?

## References

- [operations.md](../operations.md)
