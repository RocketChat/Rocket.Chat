# Proposal: a lighter DDP wire

Status: draft. A prototype of steps 1 and 3 is in `@rocket.chat/ddp-server` and `@rocket.chat/ddp-client` (`compactWire`), and the web client opts in. Step 6 was tried locally, outside this branch. The wire-size numbers come from a benchmark run outside the repository.

## Context

Every client that speaks DDP holds a WebSocket to `@rocket.chat/ddp-server`, in the monolith or in ddp-streamer
([features/ddp-sessions.md](../features/ddp-sessions.md)). Today the wire is the one Meteor defined:

- every frame is EJSON text (`packages/ddp-server/src/codec.ts`), and binary frames are refused;
- neither the monolith (`apps/meteor/server/lib/realtime/websocket.ts`) nor ddp-streamer enables
  `permessage-deflate`, which `ws` leaves off by default;
- a stream event repeats in every frame what its subscription already says: `msg`, `collection`, `id: "id"`, `fields`
  and `eventName`;
- a message event carries both `msg` and `md`, the message-parser AST of the same text, although the client has the
  parser;
- a session is ready only after three sequential round trips once the socket is open: `connect`, `login`, then one
  `sub` frame per stream;
- a reconnection starts from zero: a new login, every subscription again, then the cached stores and the open rooms
  fetch what they missed over REST.

What we want is fewer bytes per event and fewer round trips per connection, without touching the clients that speak
DDP as it is today (mobile, desktop, bots, integrations).

Out of scope: replacing DDP with another protocol, changing which events the server emits, and the server-side cost of
producing an event.

## Measurements

### Handshake

Measured against open.rocket.chat from a Node client sending what the web client sends:

| Step                                  | Time    |
| ------------------------------------- | ------- |
| `connect` → `connected`               | 156 ms  |
| `login` (resume) → `result`           | 160 ms  |
| 25 `sub` frames → last `ready`/`nosub` | 276 ms  |
| Socket open → ready                   | ~590 ms |

The 25 `sub` frames are about 3 KB upstream.

With the prototype, a real `ddp-server` and a real `DDPSDK` behind a proxy that adds latency, a login taking 5 ms and
25 subscriptions taking 4 ms each, from `new WebSocket` to every subscription ready (median of 15):

| RTT    | DDP today | DDP, login and subscriptions not awaited | `rc-ddp.2`, token in the handshake |
| ------ | --------- | ---------------------------------------- | ---------------------------------- |
| 20 ms  | 206 ms    | 186 ms                                   | 156 ms                             |
| 80 ms  | 451 ms    | 375 ms                                   | 293 ms                             |
| 150 ms | 742 ms    | 581 ms                                   | 426 ms                             |

`rc-ddp.2` also sends 33% fewer bytes upstream and 42% fewer downstream during that start. Without the compact wire,
not awaiting the login saves one round trip but not the `connect` one: the client holds every frame until `connected`.

### Wire size

The corpus is 2,024 server-to-client frames in the exact shape the server emits:

- 800 `stream-room-messages` events whose text is real (this repository's commit messages), with `md` produced by the
  real `@rocket.chat/message-parser`;
- `subscriptions-changed`, `user-activity` and `user-status` events in the same proportion as the messages;
- pings.

Ids, users (60) and rooms (30) are generated, so the compressors that keep a context across frames are measured on a
more repetitive stream than production's. Compression uses the `permessage-deflate` implementation of the `ws` version
the server runs.

| Encoding                                             | Bytes vs today | Server CPU per frame      |
| ---------------------------------------------------- | -------------- | ------------------------- |
| JSON/EJSON (today)                                   | 100%           | 0.8 µs                    |
| Dates as numbers instead of EJSON `$date`            | 96.6%          |                           |
| msgpack or CBOR                                      | 83%            | 1.2 µs                    |
| Without `md`                                         | 76.4%          |                           |
| Compact envelope `[op, subscription, args]`          | 76.6%          | 0.7 µs                    |
| msgpack with a per-connection key table              | 50.8%          | 1.2 µs, per socket        |
| **Compact envelope, without `md`**                   | **53%**        | 0.7 µs                    |
| `permessage-deflate` without context takeover        | 57.7%          | 26 µs                     |
| Compact, without `md`, deflate without context      | 36.6%          | once per fan-out          |
| Compact, without `md`, deflate with a fixed dictionary | **27.4%**    | 11 µs, once per fan-out   |
| Compact, without `md`, deflate with context, window 10 | 23.2%        | per socket                |
| `permessage-deflate` with context, window 15         | 13.9%          | 22–26 µs, per socket      |
| Compact, without `md`, deflate with context, window 15 | 11.5%        | per socket                |

What the table says:

- `md` is 45% of a message event's bytes.
- The envelope is a bigger cost than text encoding: a compact envelope saves more than msgpack or CBOR does on the
  same frames.
- Compression with context takeover compresses best but cannot be shared. Today `preframe()` encodes an event once and
  writes the same frame to every subscriber; with a context per socket, each subscriber costs its own compression. A
  `user-status` event to 10,000 logged-in sessions would cost about 220 ms of CPU, and the compressor's memory is about
  300 KB per socket at window 15 (about 3 GB for 10,000 sockets), or about 12 KB at window 10.
- Compression without context, done once per fan-out, keeps `preframe()` as it is. With a fixed dictionary shipped with
  the client it reaches 27% of today's bytes. A preset dictionary is not part of `permessage-deflate`
  ([RFC 7692](https://www.rfc-editor.org/rfc/rfc7692)), so it needs binary frames and an inflate in the client:
  the browser's `DecompressionStream` takes no dictionary.

## Proposal

A client opts in by offering a subprotocol in `Sec-WebSocket-Protocol` (for example `rc-ddp.2`). A session that does
not offer it gets today's DDP, so the clients that are not updated are unaffected. The session records which wire it
speaks, and `preframe()` builds one more frame variant next to the `sockjs` and `raw` ones it builds today. Each step is
its own pull request, behind a client-side setting so both wires can run side by side and be compared.

### 1. Fewer round trips

- The `connect` frame carries the resume token, and the server answers `connected` only once the login is done.
- The client sends every stream subscription in one frame, and the server answers with one `ready` listing them.

This takes two of the three round trips off a connection (about 300 ms on open.rocket.chat).

The token stays inside a frame. Taking it from a cookie on the upgrade request would remove the login round trip too,
but a browser sends that cookie on any cross-site upgrade, so the server would be open to cross-site WebSocket
hijacking unless the `Origin` check is strict.

### 2. `md` on request

A `rc-ddp.2` session does not receive `md` in message events; the client parses `msg` as it does for a message it
composes. If parsing every incoming message is too costly on a device, the alternative is the
[compact AST format](compact-ast-format.md) instead of dropping the field.

### 3. Compact envelope

A stream event becomes `[op, subscription index, args]`: the subscription already fixes the collection and the event
name. Methods, results and the other messages keep their DDP shape inside the same array form. Dates become numbers
where the receiving type already says the field is a date.

Steps 2 and 3 together bring a frame to 53% of today's bytes at no extra CPU.

### 4. Compression once per fan-out

Only if the metrics from steps 1–3 still show bandwidth as the cost: compress each event once, without context, with a
dictionary built from the event shapes and shipped with the client, in binary frames. This step needs an inflate in the
web client and in each other client that adopts `rc-ddp.2`.

### 5. Resuming a session

The server keeps, per session, the frames it sent in the last minute with a sequence number. On reconnection the client
sends the old session id, its last sequence number and its token; if the session's buffer is still on that instance and
the token is still valid, the server replays what the client missed instead of the client logging in, subscribing and
fetching over REST again. Otherwise the client falls back to a full start, which is what always happens when a
reconnection lands on another ddp-streamer instance. This step has no measurement yet: the first deliverable is counting
how many reconnections land on the same instance within the window.

### 6. WebTransport next to the WebSocket

The `rc-ddp.2` frames do not depend on the WebSocket: they can run, unchanged, as lines on one bidirectional stream of a
[WebTransport](https://developer.mozilla.org/en-US/docs/Web/API/WebTransport) session (HTTP/3 over QUIC). The client
tries WebTransport where the browser has it and the server announces it, and falls back to the WebSocket when the
session does not open within a few seconds; both reach the same `Session`, so the server logic is shared. With no
subprotocol header, the first line on the stream carries what `Sec-WebSocket-Protocol` carries today, token included.

Tried locally with the real `ddp-server` and the same 5 ms login and 25 subscriptions as above, TLS on every transport,
latency added on both the TCP and the UDP path (median of 15, from opening the connection to every subscription ready):

| RTT    | DDP over `wss` | `rc-ddp.2` over `wss` | `rc-ddp.2` over WebTransport |
| ------ | -------------- | --------------------- | ---------------------------- |
| 20 ms  | 259 ms         | 209 ms (−19%)         | 193 ms (−25%)                |
| 80 ms  | 622 ms         | 450 ms (−28%)         | 380 ms (−39%)                |
| 150 ms | 1045 ms        | 730 ms (−30%)         | 590 ms (−44%)                |

The login lands at the same time on both `rc-ddp.2` transports (about three round trips); WebTransport is one round
trip earlier to ready because QUIC sets up transport and TLS in one round trip, and the token and the subscriptions
leave in the same write. The web client also ran against a local dev server over WebTransport, through a bridge that
turns each stream into a WebSocket to the server.

Pros:

- one round trip fewer on every connection, on top of steps 1 and 3;
- a reconnection can use 0-RTT, sending the token in the first packet;
- the connection survives a change of network (Wi-Fi to mobile data) instead of dropping and starting over;
- a lost packet only delays its own stream, so later events are not held behind it;
- the wire, the codec and the `Session` are the same, so the server keeps one implementation.

Cons:

- Node has no HTTP/3 server: it needs a native addon (the experiment used `@fails-components/webtransport`) or a
  sidecar, and the bridge in the experiment adds a hop the measurement does not show;
- the load balancer must pass UDP and HTTP/3 through to the server, which many do not;
- networks that block UDP, common in companies, never open the session, so the WebSocket stays as the fallback and the
  fallback adds its timeout to the start there;
- browser support is not universal: Chrome, Edge and Firefox have it, Safari support is to be checked;
- the fan-out frames `preframe()` builds are WebSocket frames; this transport needs the payload as text as well;
- the local benchmark has no packet loss and no 0-RTT, which is where most of the gain on mobile networks would be.

In production the server uses its regular certificate. The experiment ran on a self-signed one, which a browser only
accepts when the client pins its SHA-256 hash (`serverCertificateHashes`, certificates valid for 14 days at most).

## Measuring

Each step ships with what it needs to be compared against today's wire on the same deployment:

- bytes written per session (`bytesWritten` of the socket), per wire;
- event loop delay and CPU of the DDP process during a fan-out;
- time from socket open to the client being ready, and for step 5, from reconnection to the client being current.

The benchmark above should run again on captured production traffic before step 4 is decided: the context-takeover rows
in particular depend on how repetitive real traffic is.

## Open questions

These are for a person to decide:

- whether `rc-ddp.2` is negotiated by subprotocol, as proposed, or served on a separate path;
- whether the web client parses `md` itself (step 2) or receives the compact AST;
- whether step 4 is worth an inflate in every client, against plain `permessage-deflate` without context (36.6%, no
  client code);
- which clients besides the web client adopt `rc-ddp.2`, and in what order;
- whether step 6 is worth an HTTP/3 server next to the WebSocket, and whether it runs in the server process or as a
  sidecar.

## Risks

- Two wires in the server for as long as an old client speaks DDP: the codec, `preframe()` and the tests cover both.
- A bug in the new wire only reaches sessions that opted in; turning the client setting off returns them to DDP.
- WebTransport sessions must go through the same login and `Origin` checks as the WebSocket, and a client stuck
  trying it on a network that blocks UDP must fall back quickly.
- Resuming a session must check the token again: a replayed buffer must never reach a session whose user was logged
  out or whose token was revoked in the meantime.
