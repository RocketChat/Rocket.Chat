# `@rocket.chat/apps` — host↔subprocess protocol

The wire format spoken between the host controller (`packages/apps/src/server/runtime/`) and the app
subprocess (`packages/apps/base-runtime/`, run by `node-runtime`).

- **Decisions and rationale:** [ADR 0014](../../../docs/adr/0014-apps-subprocess-protocol.md),
  building on [ADR 0006](../../../docs/adr/0006-ipc-channel-transport.md) for the transport and
  [ADR 0004](../../../docs/adr/0004-in-house-jsonrpc-types-plain-msgpack-envelopes.md) for the
  envelope
- **Design detail and delivery plan:**
  [`docs/proposals/apps-runtime-sdk-ipc`](../../../docs/proposals/apps-runtime-sdk-ipc/README.md)

> **Status: this project holds the control frames, the JSON-RPC envelope, the error codes and the two
> serialization modules.** The app→host contract and the RPC machinery follow in later pull requests of the stack
> (see ADR 0014 and the delivery plan). The wire below is what the two sides speak today. Everything
> marked ⏳ is a decision of ADR 0014 that is not delivered yet.

## Channels

| Channel | Encoding | Carries |
| --- | --- | --- |
| IPC, both directions | V8 structured clone (`serialization: 'advanced'`) | JSON-RPC objects, plus the bare `_zPING` and `_zPONG` strings |
| stdout and stderr (app → host) | unstructured text | subprocess logs, which the host forwards to its own console |

The subprocess is spawned as `stdio: ['ignore', 'pipe', 'pipe', 'ipc']`. Node owns framing, ordering
and backpressure, so a malformed message cannot desync the channel.

Two rules ride on the serializer rather than on a codec:

- **No method may rely on passing a function.** Structured clone throws on one, so every message goes
  through `sanitizeForIpc` before the send, which replaces functions, symbols and `App` instances
  with `undefined`. `Buffer`, `Date`, `RegExp`, `Error`, `Map`, `Set`, shared references and cycles
  all survive.
- **Secure fields are resolved on receive, not on decode.** An object carrying the `'@@SecureFields'`
  marker can sit at any depth of a message, so the subprocess walks each incoming message and applies
  the fields its app has permission for. The host never resolves them.

Any message on the channel — not just `_zPONG` — counts as liveness host-side.

## Surface

```text
HOST ──request──▶ APP
  app:construct | initialize | setStatus | getStatus | onEnable | onDisable |
      onInstall | onUninstall | onUpdate | onSettingUpdated | onPreSettingUpdate
  app:{check*|execute*}                       ~70 listeners; params [context],
                                              except the *PostMessageDeleted pair, [message, context]
  app:execute{BlockAction|ViewSubmit|ViewClosed|ActionButton|LivechatBlockAction}Handler
  app:executePreFileUpload                    [{ file, path }]
  api:call                                 ⏳ [{ path, httpMethod, requestData, endpointInfo }]
  slashcommand:{execute|preview|executePreviewItem}
                                           ⏳ [{ command, … }]
  scheduler:run                            ⏳ [{ processorId, jobContext }]
  videoconference:{generateUrl|customizeUrl|isFullyConfigured|onNewVideoConference|
      onVideoConferenceChanged|onUserJoin|getVideoConferenceInfo}
                                           ⏳ [{ provider, … }]
  outboundCommunication:{getProviderMetadata|sendOutboundMessage}
                                           ⏳ [{ provider, … }]
  _zPING                                      bare string, liveness (10s, 1s timeout, 4 misses → restart)

APP ──request──▶ HOST
  today   bridges:{getXBridge}:{do*}          positional params with an 'APP_ID' sentinel;
                                              reaches 155 methods
  ⏳      {domain}.{procedure}                one named object as params; 125 procedures
                                              over 22 bridges, declared in a contract

APP ──notification──▶ HOST
  today   ready | log | unhandledRejection | uncaughtException
  ⏳      runtime.{ready|log|unhandledRejection|uncaughtException}

APP ──out-of-band──▶ HOST
  _zPONG                                      bare string

RESPONSES
  app → host   success { id, result: { value, logs? } }   error { id, error: { code, message, data? } }
  host → app   success { id, result: <value> }            error { id, error: { code, message, data? } }

EVERY MESSAGE
  meta?                                       an open bag of out-of-band values, carried and never
                                              read by the bridge — the HTTP-headers analogue
```

### Method-name grammar

Method names are a **closed set**. Variable segments — command names, API paths, provider ids,
processor ids — live in `params`, never in the name, so nothing app-supplied is interpolated into a
dispatch key. (`api:call` also folds `httpMethod` into params, because an API path may itself contain
`:`.)

- **Host→app** keeps the `{category}:{member}` grammar of ADR 0014 decision 9. ⏳ The exact member
  names for the five flattened families are not scheduled (ADR 0014, follow-ups).
- **App→host** uses ⏳ a dotted procedure path, for example `message.addReaction`, in a later pull
  request of the stack. The wire method is the path verbatim, and the host looks it up in one map.
  Until then, `bridges:{getXBridge}:{do*}` stays.

### Direction asymmetries

- **App→host responses carry `{ value, logs? }`.** Host→app responses carry the raw value. Only the
  subprocess produces app logs.
- **App→host params are not validated at A.** ⏳ The host validates them against the contract later
  in the stack. Host→app payloads are self-sent and covered by types alone.

### Caller identity

Today the host takes the caller identity from the `'APP_ID'` sentinel in the positional params.

⏳ The app id stops crossing the wire later in the stack. Each handler then reads `ctx.appId`. An app id
that the app supplies as an argument becomes a `targetAppId` field of the input.

## Control frames and the envelope

- **`framing/control.ts`** defines `_zPING`, `_zPONG` and `isControlFrame()`. Both frames are bare
  strings, and the module has no dependency.
- **`framing/jsonrpc.ts`** defines the JSON-RPC envelope: the four object types, the factories, the
  type guards and `JsonRpcError`. Both sides import it by its subpath,
  `@rocket.chat/apps/protocol/dist/framing/jsonrpc`.
- **`framing/errors.ts`** defines the closed set of error codes, the `error.data` shape of each code
  and the helpers that turn a thrown value into the data and the message of a `-32000` error.
  `framing/jsonrpc.ts` imports it.
- **`serialization/sanitizer.ts`** is `sanitizeForIpc`, which runs before every send on both sides.
- **`serialization/secureFields.ts`** is the marker, the descriptor and the mapper. The walk that
  applies the fields stays in `base-runtime`, which holds the app permissions.

`src/index.ts` exports the control frames, the sanitizer and the secure-fields modules. It does not
export `framing/jsonrpc` or `framing/errors`: both sides import those modules by their subpaths. The subprocess imports every
module it needs by its subpath.

## Layout

```text
packages/apps/protocol/
├── src/
│   ├── index.ts              exports the control frames, the sanitizer and the secure fields
│   ├── framing/
│   │   ├── control.ts        _zPING / _zPONG + isControlFrame
│   │   ├── errors.ts         the error codes and the data shape of each
│   │   └── jsonrpc.ts        envelopes, factories, guards
│   └── serialization/
│       ├── sanitizer.ts      strips functions and App instances before a send
│       └── secureFields.ts   the marker, the descriptor and the mapper
├── tests/
│   ├── framing/              control.test.ts, errors.test.ts, jsonrpc.test.ts
│   └── serialization/        sanitizer.test.ts
├── tsconfig.json
├── tsconfig-tests.json
└── README.md
```

Run the tests with `yarn test:protocol`, and typecheck them with `yarn typecheck:protocol-tests`.

Constraints on what may live here:

- **This project builds first**, so it cannot import `AppBridges` or any other host module.
- **The subprocess imports by subpath**, not through the `src/index.ts` barrel, so it loads only
  the modules it needs.

Everything here compiles `strict: true`, unlike the host and `base-runtime`.

The app→host contract and the RPC machinery follow in later pull
requests of the stack. [ADR 0014](../../../docs/adr/0014-apps-subprocess-protocol.md) records the
decisions.
