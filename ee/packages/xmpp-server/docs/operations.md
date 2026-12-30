# Operations

What an administrator configures, on both sides of the federation, and how the microservice
is run. Behaviour is specified in [specs/](specs/); the code layout in
[architecture.md](architecture.md).

Rocket.Chat acts as a native XMPP server: it federates directly with any other XMPP server
over the standard server-to-server (S2S) protocol, without bridges. This is independent from,
and can coexist with, the XMPP support offered through the Matrix federation appservice bridge
(`Federation_XMPP_*` settings). It requires an enterprise license with the `xmpp-federation`
module and the `xmpp-server-service` microservice.

## Admin settings

Under **Admin → Settings → Federation → XMPP Server (Native)**. The section labelled
**XMPP** next to it configures the Matrix bridge, not this server. Every setting except
**Enabled** is read-only until **Enabled** is on.

| Setting | Label | Default | Purpose |
| --- | --- | --- | --- |
| `XMPP_Server_Enabled` | Enabled | off | Master toggle for the native XMPP server |
| `XMPP_Server_Domain` | XMPP Domain | empty | The XMPP domain this server serves (e.g. `chat.example.com`). This is the domain part of every local user's JID. The server does not start while it is empty |
| `XMPP_Server_Port` | S2S Port | `5269` | S2S listen port |
| `XMPP_Server_TLS_Certificate` | TLS Certificate (PEM) | empty | PEM certificate chain used for STARTTLS |
| `XMPP_Server_TLS_Key` | TLS Private Key (PEM) | empty | PEM private key |
| `XMPP_Server_MUC_Subdomain` | MUC Subdomain | `conference` | Subdomain of the MUC service (`conference.chat.example.com`) |
| `XMPP_Server_Domain_Allow_List` | Domain Allow List | empty | Comma-separated remote domains allowed to federate; empty allows all. Matched exactly, see below |
| `XMPP_Server_Presence_Enabled` | Exchange Presence | on | Toggle presence exchange (both directions) |
| `XMPP_Server_Chat_States_Enabled` | Exchange Typing Indicators | on | Toggle typing indicators (XEP-0085 chat states) in DMs and rooms, both directions, for the whole workspace |

A hidden setting, `XMPP_Server_Message_Id_Secret`, is generated once at first start. Inbound
message ids are derived from it, and corrections depend on those ids staying stable
([ADR 0014](adr/0014-inbound-message-id-is-derived-from-room-author-and-sender-id.md)).
Do not change or clear it.

### When a change takes effect

- **Domain, port, MUC subdomain, certificate, key or Domain Allow List**: the listener
  restarts at once and every open S2S connection is dropped. Reordering, re-casing or
  repeating allow list entries is not a change and keeps the connections open.
- **Exchange Presence**: takes effect at once.
- **XMPP turned off, unlicensed or without a valid domain**: existing XMPP rooms become
  read-only until it is back. Messages posted before that and not sent stay unsent.
- **License loses `xmpp-federation`**: the listener stops at once. When Rocket.Chat was down as
  it happened, for example restarted with another license, it stops within about a minute.
- **Settings or license cannot be read**: nothing changes and open S2S connections stay up.
  The read is retried at intervals that grow to at most a minute; each failure logs
  `Failed to read native XMPP server configuration`. A change made meanwhile, such as
  removing a domain from the allow list, applies only once a read succeeds.

### Domain allow list

Each entry is compared with the whole remote domain after IDNA and lowercase normalization;
subdomains are not included. A peer's rooms live on its MUC domain, so allowing `remote.tld`
does not allow `conference.remote.tld`. To use the remote server's rooms, list both:

```
remote.tld, conference.remote.tld
```

The list is checked on every outbound stanza and on every inbound connection, SASL and
dialback attempt.

### Changing the domain on a live install

Hosted rooms store their MUC address (`<room>@conference.<old domain>`) when they are
created, and nothing rewrites it. After a domain or MUC subdomain change, existing hosted
rooms can no longer be joined from XMPP, and remote contacts keep the old JIDs of local
users. Choose the domain before creating XMPP rooms. Renaming a hosted room in Rocket.Chat
does not change its MUC address either.

## DNS

For other XMPP servers to reach you, publish SRV records for the XMPP domain **and** the MUC
subdomain, pointing at the host running the microservice and the port in `XMPP_Server_Port`:

```
_xmpp-server._tcp.chat.example.com.            IN SRV 0 5 5269 rc-host.example.com.
_xmpp-server._tcp.conference.chat.example.com. IN SRV 0 5 5269 rc-host.example.com.
```

If no SRV records exist, remote servers fall back to resolving the domain itself on port 5269.
In that case `chat.example.com` and `conference.chat.example.com` must resolve to the host
directly, and the listener must be on 5269. With any other port the SRV records are required.

This server resolves peers the same way: SRV `_xmpp-server._tcp.<domain>`, then the domain on
5269.

## TLS certificate

The certificate should cover both the XMPP domain and the MUC subdomain (SAN entries for
`chat.example.com` and `conference.chat.example.com`, or a wildcard). TLS is on only when
both the certificate and the key are set.

**With a certificate**, TLS is mandatory in both directions. Inbound connections are told
STARTTLS is required, and outbound connections to a peer that does not offer STARTTLS are
abandoned. A publicly trusted certificate also enables SASL EXTERNAL with peers. With a
self-signed one, federation still works through dialback, as long as the peer accepts
encrypted streams it cannot verify (see [Configuration on the XMPP side](#configuration-on-the-xmpp-side)).
This server accepts peers' self-signed certificates the same way.

**Without a certificate**, the server never offers STARTTLS and never starts it outbound,
even when the peer offers it. It federates over cleartext dialback only with peers that allow
cleartext, which excludes peers configured to require encryption
([ADR 0004](adr/0004-starttls-required-sasl-external-preferred-dialback-fallback.md)).

## Network

The listener binds `0.0.0.0:<XMPP_Server_Port>` inside the `xmpp-server-service`
microservice, not in the main Rocket.Chat process. It is not HTTP: it cannot sit behind the
usual reverse proxy. Expose the port directly or through a TCP-level proxy.

| Direction | What |
| --- | --- |
| Inbound TCP to `XMPP_Server_Port` | remote servers connecting to you, including the dialback verification connections they make back to you |
| Outbound TCP to remote S2S ports | connections you originate, including your own dialback verification connections. The port is 5269 or whatever the peer's SRV records give |
| Outbound DNS | SRV and address lookups for every peer domain |

## The microservice

`ee/apps/xmpp-server-service` is the only host of `XMPPServerService`. The Rocket.Chat server does not
register it in either deployment mode. Without the microservice, the server's `XMPPServer.*`
calls from the hooks resolve to nothing and the feature is inactive
([ADR 0002](adr/0002-integration-service-runs-only-as-a-microservice.md)).

```sh
# Rocket.Chat started with TRANSPORTER=TCP (or a NATS URL), then:
yarn workspace @rocket.chat/xmpp-server-service ms
```

`ms` defaults `TRANSPORTER` to `TCP` and `MONGO_URL` to `mongodb://localhost:3101/meteor`, the
database `yarn dev` starts; set both for anything else. The service reads and writes MongoDB directly.

The process starts only after the Rocket.Chat server's `settings` and `license` services are reachable. The
S2S listener binds `XMPP_Server_Port` in this process. `GET /health`, `GET /stats` and
`GET /metrics` are served on `PORT`.

The generic `ee/apps/Dockerfile` builds it with `SERVICE=xmpp-server-service`, with a FIPS
variant alongside. The image sets `PORT=3000` and exposes only 3000 and 9458: publish the S2S
port yourself.

Each process opens its own listener with its own in-memory state, so run **one instance per
XMPP domain** ([ADR 0012](adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)).

### Environment variables

| Variable | Effect |
| --- | --- |
| `MONGO_URL` | Required. The Rocket.Chat database |
| `TRANSPORTER` | The broker transport, the same value the Rocket.Chat server runs with (`TCP` or a NATS URL) |
| `PORT` | Health, stats and metrics port. Default 3039; the Docker image sets 3000 |
| `LOG_LEVEL` | `warn`, `info` or `debug`; any other value is ignored. Without it loggers stay at `warn`, because the `Log_Level` admin setting only takes effect inside the Rocket.Chat server's own process. At `debug` each inbound event is logged by name, together with connection, dialback and dropped-stanza diagnostics |
| `XMPP_DECODE_ONLY` | `true` parses, routes and answers at the protocol level but forwards nothing to Rocket.Chat; hosted-MUC joins skip the database check and remote-MUC joins request no history. For load-testing decoding alone |
| `XMPP_DNS_OVERRIDES` | `domain=host:port,…` answers S2S lookups for the listed domains without DNS; every other domain resolves normally. Lets load-test peers on local ports pass dialback. A malformed entry stops the service at startup |
| `MS_METRICS`, `MS_METRICS_PORT` | The broker's own Prometheus metrics, off unless `MS_METRICS=true`, on port 9458 by default. Same as every other microservice |

### Observability

`GET /stats` on `PORT` returns a JSON snapshot:

- `decoded`: running totals of every inbound event the protocol core has decoded, by event name.
- `inflight`, `completed`, `failed`: the Rocket.Chat-side handling of those events. A handler
  counts as in flight from the moment its event is decoded until its database writes and
  broker calls settle. `room.user-activity`, a local user's typing in any room, is counted
  here too, though it is not decoded from XMPP.
- `decodeOnly`: whether the service runs with `XMPP_DECODE_ONLY=true`.
- `durations`: handler latency per event, as cumulative histogram buckets (`le` in seconds,
  `counts`) and a `total`.
- `eventLoopLagP99Ms`: the 99th-percentile event-loop delay since the previous `/stats` read.
  Every read resets it, so let only one poller read it.
- `rssBytes`.

`GET /metrics` exposes, in Prometheus format, the Node defaults plus:

| Metric | Labels |
| --- | --- |
| `xmpp_inbound_decoded_total` | `event` |
| `xmpp_handler_inflight` | `event` |
| `xmpp_handler_completed_total` | `event`, `outcome` |
| `xmpp_handler_duration_seconds` | `event` |

Inbound handling has no queue and no concurrency limit: handlers start as stanzas arrive and
never throttle the socket. An overloaded service accepts everything and falls behind silently;
what grows is `inflight`, not refused traffic.

## Configuration on the XMPP side

Usually **none**: this is standard XMPP federation, and public XMPP servers federate with
unknown domains by default. Checks for the remote administrator if federation does not come
up:

- S2S must be enabled and port 5269 open in both directions (the default on Prosody, ejabberd
  and Openfire).
- If the remote server **requires verified TLS certificates for S2S** (Prosody
  `s2s_secure_auth = true`), the Rocket.Chat certificate must be publicly trusted or
  explicitly allowed on their side (Prosody `s2s_insecure_domains`).
- If the remote server **requires encryption**, Rocket.Chat must have a certificate
  configured (see [TLS certificate](#tls-certificate)).
- If the remote server runs a domain allowlist, `chat.example.com` and
  `conference.chat.example.com` must be on it.

## How users start communicating

### From the Rocket.Chat side

- **Direct message a remote XMPP user**: open the new Direct Message dialog and type the full
  JID (`alice@remote.tld`). A DM room is created; messages are delivered to the remote server
  and replies arrive in the same room. The remote user shows up like any other federated user.
- **Create an XMPP room**: in the channel-creation dialog, under **Advanced settings**, turn
  on **XMPP Federated**. The toggle is enabled when the XMPP server is on, the license has the
  `xmpp-federation` module and you hold `access-federation`. It cannot be combined with Matrix
  federation, encryption, broadcast or read-only. This creates a normal Rocket.Chat channel
  or group that is also a MUC room at `<name>@conference.chat.example.com`, with the name
  escaped as XEP-0106 requires. Public channels can be joined by anyone on the XMPP network,
  subject to the allow list; private groups only by invited users. Changing a room between
  public and private, or changing its topic, is advertised over XMPP at once.
- **Invite a remote XMPP user to a room you host**: add them by full JID in the members field
  of the channel-creation dialog or later through **Members → Add users**. They become a
  member and receive a mediated MUC invitation. A JID can only be added to a room created as
  XMPP Federated; any other room refuses it with `error-xmpp-users-in-non-xmpp-rooms`.
- **Join a room hosted on a remote XMPP server**: not possible on your own initiative. A
  remote user must invite you. The invitation is acted on at once, with no step to accept it:
  you are joined to the remote room, which appears in your sidebar as a **private group**
  named `<room>:<conference domain>` with a globe icon. Other members of the group can add
  local users, who are joined to the remote room too. The `/xmpp-join` slash command belongs
  to the Matrix bridge and does not reach this server.

### From the XMPP side

- **Direct message a Rocket.Chat user**: message `username@chat.example.com` from any client.
  No prior contact or subscription is required.
- **Presence**: send a subscription request to a Rocket.Chat user you already share a DM
  with; it is accepted automatically, and a request back is sent. Requests from anyone else
  are declined. With **Exchange Presence** off, requests get no answer at all. See
  [the presence spec](specs/presence.md) for what is exchanged after that.
- **Join a Rocket.Chat-hosted room**: join `<room>@conference.chat.example.com` as a regular
  MUC. Public channels admit anyone; private groups require an invitation (a join without one
  is refused with `registration-required`). `disco#items` on `chat.example.com` lists the
  conference service, and `disco#items` on `conference.chat.example.com` lists its public
  rooms.
- **Invite a Rocket.Chat user to a room on your server**: send a MUC invite, mediated
  (XEP-0045 §7.8) or direct (XEP-0249), to `username@chat.example.com`. Rocket.Chat joins the
  room on their behalf immediately and mirrors it as a private group. Anyone on an allowed
  domain can do this. A second invite to the same room adds the new invitee to the existing
  group.

## Known limitations

Gaps an administrator or user will notice today. Each is recorded in its spec, as a known
defect or as out of scope; the spec has the details.

### Remote rooms

Invitations to a remote room whose name the workspace's channel-name validation rejects are
dropped ([remote-muc](specs/remote-muc.md), Out of scope).

## Running the end-to-end suite

The suite in `tests/end-to-end/` runs against servers you already have, or against the
[Openfire stack](#the-openfire-stack), which sets them all up. It is not part of CI.

What the servers need:

- **XMPP server**: in-band registration (XEP-0077) is open, with no limit on registrations
  per IP, since every suite registers fresh accounts; MUC is on, and rooms can archive
  (XEP-0313) and stamp XEP-0359 stanza ids, which some of the duplicate cases depend on; S2S
  accepts a peer without STARTTLS when Rocket.Chat has no TLS certificate.
- **Rocket.Chat**: the repo's test admin exists (as under `TEST_MODE`,
  `apps/meteor/tests/data/user.ts`); the XMPP server is enabled; the allow list is empty or
  includes both the XMPP server's domain and its MUC domain. The suite checks the domain
  before every suite and the MUC domain before the remote-room one.
- **xmpp-server-service**: runs without `XMPP_DECODE_ONLY`.
- **Name resolution**: each server resolves the other's domain and MUC subdomain, through
  DNS, `/etc/hosts` or `XMPP_DNS_OVERRIDES` on the service.
- **Node**: trusts the XMPP server's certificate, for example with `NODE_EXTRA_CA_CERTS`
  pointing at a local mkcert root.

```sh
NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem" XMPP_E2E_XMPP_DOMAIN=xmpp.host \
yarn workspace @rocket.chat/xmpp-server test:e2e
```

One file, or a single case by name, from `ee/packages/xmpp-server`:

```sh
node --import tsx --test --test-force-exit --test-name-pattern='stores a message from the room once' tests/end-to-end/remote-muc.spec.ts
```

| Variable | Default |
| --- | --- |
| `XMPP_E2E_XMPP_DOMAIN` | required: the XMPP server's domain |
| `XMPP_E2E_XMPP_SERVICE` | `xmpp://localhost:5222` |
| `XMPP_E2E_XMPP_MUC_DOMAIN` | `conference.<domain>` |
| `TEST_API_URL` | `http://localhost:3000`, the same variable as every other e2e suite |
| `XMPP_E2E_RC_DDP_URL` | `TEST_API_URL`. With microservices, point it at the DDP streamer (for example `http://localhost:4000`): it owns websocket sessions, and presence depends on them |
| `XMPP_E2E_SERVICE_URL` | `http://localhost:3039`. When it does not answer, the `/stats` checks are skipped |

### The Openfire stack

`docker-compose.test.yml` runs Rocket.Chat in microservices mode (with the account,
authorization, presence, DDP streamer and XMPP server services) and Openfire 5.1 in its
default configuration, already federating with each other. `yarn test:e2e:stack` builds the images
from the working tree, starts the stack, runs the suite against it and tears it down:

```sh
echo 'ENTERPRISE_LICENSE=<license with the xmpp-federation module>' > ee/packages/xmpp-server/.env
yarn workspace @rocket.chat/xmpp-server test:e2e:stack
```

| Option | Effect |
| --- | --- |
| `--image-tag <tag>` | Use the images CI published under that tag (`pr-12345`, `develop`) instead of building |
| `--skip-build` | Reuse the images the previous run built |
| `--no-test` | Start the stack and leave it running, to use it by hand |
| `--keep-running` | Leave the stack running after the suite |
| `--dev` | Run `xmpp-server-service` on this package's local `dist` and leave the stack running |
| `--reload` | On a stack started with `--dev`: compile the package, restart `xmpp-server-service` and run the suite |
| `--rebuild <service>` | On a running stack: build one image (`rocketchat` or one of the services above) from the working tree, recreate its container and run the suite; repeatable |
| `--down` | Tear down a stack left running |
| `-- <args>` | Pass `node --test` arguments instead of the whole suite, e.g. `-- --test-name-pattern='…' tests/end-to-end/remote-muc.spec.ts` |

#### Iterating on the package

A change to this package only needs `xmpp-server-service` to run it, unless it touches one of
the few constants and helpers Rocket.Chat imports from it. `--dev` mounts the package's `dist`
(`docker-compose.dev.yml`) over the one in the image, so each change after that costs a
compile and a restart of the service instead of an image build and a new stack:

```sh
yarn workspace @rocket.chat/xmpp-server test:e2e:stack --skip-build --dev
# after each change
yarn workspace @rocket.chat/xmpp-server test:e2e:stack --reload -- tests/end-to-end/hosted-muc.spec.ts
```

`--dev` combines with a fresh build, `--skip-build` or `--image-tag`. Only the package itself
is mounted; its dependencies, including other workspace packages such as `@rocket.chat/models`,
come from the image. A change to them or a new dependency needs
`--rebuild xmpp-server-service`; a change on the Rocket.Chat side (the hooks in
`apps/meteor/ee/server/hooks/xmpp/`, the settings), or to an export of this package that
Rocket.Chat imports, needs `--rebuild rocketchat`, which also restarts `xmpp-server-service` on
the rebuilt `dist`. Either rebuilds that one image and leaves the rest of the stack running. The
database keeps its state across reloads and rebuilds; `--down` and a new `--dev` start over.

| | Rocket.Chat | Openfire |
| --- | --- | --- |
| XMPP domain | `rc.test` | `openfire.test` |
| Reached at | `http://localhost:3000`, the test admin (`rocketchat.internal.admin.test`, same password) | `xmpp://localhost:5222`; admin console `http://localhost:9090` (`admin` / `admin`) |
| Host port variable | `XMPP_STACK_RC_PORT` | `XMPP_STACK_OPENFIRE_C2S_PORT`, `XMPP_STACK_OPENFIRE_ADMIN_PORT` |

The service's `/stats` is on `XMPP_STACK_SERVICE_PORT` (3039), and the DDP streamer on
`XMPP_STACK_DDP_PORT` (4000). The license is validated against `XMPP_STACK_ROOT_URL`,
`http://rc.host` by default.

`XMPP_STACK_RC_PORT` is a proxy, as in a microservices deployment: it sends `/websocket` and
`/sockjs` to the DDP streamer and everything else to Rocket.Chat. A user is online only while
they hold a DDP streamer session, so a browser on that port is what shows a Rocket.Chat user
online to XMPP contacts. XMPP clients such as Gajim send typing only to a contact who is online.

Inside the stack each server's domain and `conference.` subdomain are network aliases, with
no SRV records, so both sides reach each other on 5269. The `certs` container issues a private
CA and both servers' certificates on the first start, into `docker-compose/certs/generated/`
(gitignored, removed on teardown). Point an XMPP client on the host at that `ca.pem` to trust
Openfire.
