# `@rocket.chat/apps` — host↔subprocess protocol

The wire format spoken between the host controller (`packages/apps/src/server/runtime/`) and the app
subprocess (`packages/apps/base-runtime/`, run by `node-runtime`).

- **Decisions and rationale:** [ADR 0014](../../../docs/adr/0014-apps-subprocess-protocol.md),
  building on [ADR 0006](../../../docs/adr/0006-ipc-channel-transport.md) for the transport and
  [ADR 0004](../../../docs/adr/0004-in-house-jsonrpc-types-plain-msgpack-envelopes.md) for the
  envelope
- **Design detail and delivery plan:**
  [`docs/proposals/apps-runtime-sdk-ipc`](../../../docs/proposals/apps-runtime-sdk-ipc/README.md)

> **Status: this project holds the control frames, the JSON-RPC envelope, the error codes, the two
> serialization modules, the RPC machinery and the app→host contract.** The contract declares every
> domain that the subprocess calls. E deletes the legacy `bridges:` path, which the subprocess no
> longer sends (see ADR 0014 and the delivery plan). Everything marked ⏳ is a decision of ADR 0014
> that a later pull request delivers.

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
  legacy  bridges:{getXBridge}:{do*}          positional params with an 'APP_ID' sentinel; the
                                              host still answers it, but the subprocess no longer
                                              sends it. ⏳ E deletes it
  now     {domain}.{procedure}                one named object as params, declared in a contract;
                                              every domain

APP ──notification──▶ HOST
  runtime.ready                               params {}
  runtime.log                                 params { params: unknown[] }
  runtime.unhandledRejection                  params { error: string }
  runtime.uncaughtException                   params { error: string }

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
- **App→host** uses a dotted procedure path, `domain.procedure`, for example `role.getCustomRoles`.
  The wire method is the path verbatim, and the host looks it up in one map. A domain or a
  procedure name holds no dot. ⏳ The host still answers the `bridges:{getXBridge}:{do*}` methods
  until E deletes them.

### Direction asymmetries

- **App→host responses carry `{ value, logs? }`.** Host→app responses carry the raw value. Only the
  subprocess produces app logs.
- **App→host params are validated against the contract.** `dispatch` runs the input schema of the
  procedure before the handler. ⏳ The `bridges:` methods stay unvalidated until E deletes them.
  Host→app payloads are self-sent and covered by types alone.

### Caller identity

On a contract path the app id does not cross the wire. Each handler reads `ctx.appId`, which the
controller sets from the connection. No input declares a field named `appId`, and a field whose
value reads `'APP_ID'` reaches the handler unchanged.

On a `bridges:` method the host still takes the caller identity from the `'APP_ID'` sentinel in the
positional params. ⏳ E deletes that path. An app id that the app supplies as an argument is a
`targetAppId` field of the input, for example in `user.deleteUsersCreatedByApp` and the three
`moderation` procedures.

An input schema does not check the unlisted keys of a loose nested object, so an app id can still
travel inside one. When the host method reads such a nested app id, the handler replaces it with
`ctx.appId` or removes it. In the `livechat` domain, `resolveVisitor` and `updateVisitorExternalId`
drop the `appId` of the external id. In the `user` domain, `create` replaces the `appId` of the new
user's descriptor when the descriptor carries one. `http.call` sets the app id of the request.
`scheduler` appends the app id to a job id that does not end in it, because the suffix names the
app whose processor runs. `uiInteraction.notifyUser` sets the app id of the interaction and of its
view. `oauthApps.update` replaces the app id that the fields of the update carry.
`appResource.registerOutboundProvider` sets the app id of the provider.

## The RPC machinery

Three modules hold the machinery. A contract is a plain object of domains, each a map of
procedures, and the path of a procedure is `domain.procedure`.

- **`rpc/contract.ts`** holds the builders. `request({ input, output })` declares a procedure that
  the host answers, and `notification({ input })` declares one that it does not. The `input` is a
  `z.strictObject`, which the builder checks at run time, because Zod types `z.object` and
  `z.strictObject` alike. `type<T>()` declares the output type, which exists only at compile time.
  `shaped<T>()({ ... })` validates only the fields that a call depends on and types the object as
  the full Apps-Engine interface `T`.
- **`rpc/server.ts`** holds `implement`, which the host loads. `implement(contract, handlers,
  { use })` binds one handler to each procedure and returns `{ contract, call, dispatch }`.
  It throws when a handler is missing, and a handler that the contract does not declare does not
  type check. A `Middleware` wraps every handler in `use`, in order, and it can return without a
  call to `next`.
- **`rpc/client.ts`** holds `createClient`, which the subprocess loads. It takes a `Transport`,
  `{ request, notify }`, which is the send half of the messenger, and returns a typed
  `{ request, notify }` pair. A request resolves with the `result` of the response, or rejects
  with an `Error` that carries the message of the error response. A procedure whose params can all
  be left out takes no params argument.

```ts
import { z } from 'zod';

import { request, type } from '@rocket.chat/apps/protocol/dist/rpc/contract';
import { implement } from '@rocket.chat/apps/protocol/dist/rpc/server';
import { createClient } from '@rocket.chat/apps/protocol/dist/rpc/client';

const contract = {
	role: {
		getCustomRoles: request({ input: z.strictObject({}), output: type<string[]>() }),
	},
};

type Ctx = { appId: string };

// the host
const implementation = implement<typeof contract, Ctx>(contract, {
	role: { getCustomRoles: async ({ ctx }) => [`a role of ${ctx.appId}`] },
});

const response = await implementation.dispatch({ jsonrpc: '2.0', id: 1, method: 'role.getCustomRoles', params: {} }, { appId: 'app-1' });

// the subprocess
const client = createClient<typeof contract>({
	request: async ({ method, params }) => ({ result: await sendToHost(method, params) }),
	notify: ({ method, params }) => void sendToHost(method, params),
});
const roles = await client.request('role.getCustomRoles');
```

`call(path, params, ctx)` runs one procedure and throws on every failure: validation, then the
middleware, then the handler. `dispatch(message, ctx)` answers one inbound message. A request always
gets a response, whose `result` is `null` when the handler returns nothing. A notification gets none,
and its failure rejects.

`base-runtime/src/lib/host.ts` exports `createHostClient(send, notify)`, which builds the client of
the host contract on `Messenger.sendRequest` and `Messenger.sendNotification`, or on a recording
sender in a test.

### Error mapping

`dispatch` turns a failure into an error response, and `toJsonRpcError` picks the code.

| Failure | Code | `data` |
| --- | --- | --- |
| a method that the contract does not declare | `-32601` | `detail`, the path |
| params that fail the input schema | `-32602` | `detail`, a `string[]` of `<path>: <message>` |
| a request sent to a notification procedure, or the reverse | `-32600` | none |
| a thrown value with the code `-32070` | `-32070` | `{ name }` |
| any other thrown value | `-32000` | `toServerErrorData`, `{ name?, stack? }` |

The `-32000` message comes from `toServerErrorMessage`. An unknown key is named by the key in
`detail`, for example `email.extra: Unrecognized key`.

### The type of a result

`Wire<T>` is the part of the output type `T` that survives the send, and a client returns
`Wire<T>`. It drops a function member. The sanitizer replaces a function with `undefined`, and a
structured clone drops the prototype of a class instance, so no function member reaches the
receiver. `Map`, `Set`, `Date`, `RegExp`, `Error` and the buffers keep their types.

### What loads Zod

`rpc/contract.ts`, `rpc/server.ts` and `contracts/` load Zod, so the host loads them and the
subprocess does not. The subprocess imports `rpc/client` and the contract by `import type` only,
and it gets the typed client without a run-time import of Zod. `src/index.ts` exports
`rpc/contract` and `rpc/server`, and never `rpc/client`. A subprocess file that is not a test must
not import Zod.

## The host contract

`contracts/hostContract/` declares the calls of the app to the host, one file for each domain:

| Domain | Procedures | Kind |
| --- | --- | --- |
| `appResource` | `provideSlashCommand`, `modifySlashCommand`, `enableSlashCommand`, `disableSlashCommand`, `provideApi`, `listApis`, `registerProcessors`, `registerActionButton`, `registerExternalComponent`, `provideVideoConfProvider`, `registerOutboundProvider`, `provideSetting`, `getSettingById`, `updateSettingValue`, `updateSettingSelectOptions` | request |
| `callHistory` | `getById`, `getByCallId`, `search` | request |
| `cloudWorkspace` | `getWorkspaceToken` | request |
| `contact` | `getById`, `verifyContact`, `addContactEmail` | request |
| `email` | `sendEmail` | request |
| `environmentalVariable` | `getValueByName`, `isReadable`, `isSet` | request |
| `http` | `call` | request |
| `internal` | `getUsernamesOfRoomById` | request |
| `livechat` | `isOnline`, `isOnlineAsync`, `createMessage`, `createVisitor`, `createAndReturnVisitor`, `findVisitors`, `findVisitorById`, `findVisitorByEmail`, `findVisitorByToken`, `findVisitorByPhoneNumber`, `resolveVisitor`, `transferVisitor`, `updateVisitorExternalId`, `createRoom`, `closeRoom`, `countOpenRoomsByAgentId`, `findOpenRoomsByAgentId`, `findRooms`, `findDepartmentByIdOrName`, `findDepartmentsEnabledWithAgents`, `fetchLivechatRoomMessages`, `setCustomFields` | request |
| `message` | `create`, `update`, `notifyUser`, `notifyRoom`, `typing`, `getById`, `delete`, `addReaction`, `removeReaction` | request |
| `moderation` | `report`, `dismissReportsByMessageId`, `dismissReportsByUserId` | request |
| `oauthApps` | `create`, `getById`, `getByName`, `update`, `delete` | request |
| `persistence` | `create`, `createWithAssociations`, `readById`, `readByAssociations`, `remove`, `removeByAssociations`, `update`, `updateByAssociations` | request |
| `role` | `getOneByIdOrName`, `getCustomRoles` | request |
| `room` | `create`, `getById`, `getByName`, `getCreatorById`, `getCreatorByName`, `getDirectByUsernames`, `getMembers`, `getAllRooms`, `update`, `createDiscussion`, `delete`, `getModerators`, `getOwners`, `getLeaders`, `getMessages`, `removeUsers`, `getUnreadByUser`, `getUserUnreadMessageCount` | request |
| `runtime` | `ready`, `log`, `unhandledRejection`, `uncaughtException` | notification |
| `scheduler` | `scheduleOnce`, `scheduleRecurring`, `cancelJob`, `cancelAllJobs` | request |
| `serverSetting` | `getOneById`, `hideGroup`, `hideSetting`, `isReadableById`, `updateOne`, `incrementValue` | request |
| `thread` | `getById` | request |
| `uiInteraction` | `notifyUser` | request |
| `upload` | `getById`, `getBuffer`, `createUpload` | request |
| `user` | `getById`, `getByUsername`, `getBySipExtension`, `getAppUser`, `create`, `update`, `getUserUnreadMessageCount`, `getUserRoomIds`, `deleteUsersCreatedByApp`, `deactivate`, `setActiveState`, `endActiveState` | request |
| `videoConference` | `getById`, `create`, `update` | request |

`index.ts` exports `hostContract` and its type. `shared.ts` holds the schemas that more than one
domain uses: `Ref` (an object checked on its `id`), and the shapes of a message, a room and a user.
The host binds the handlers in `src/server/runtime/hostContract/`. The eight registration
procedures of `appResource` answer `null` without a host call while the subprocess restarts.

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

`src/index.ts` exports the control frames, `rpc/contract`, `rpc/server`, the sanitizer and the
secure-fields modules. It does not export `framing/jsonrpc`, `framing/errors` or `rpc/client`: both
sides import those modules by their subpaths. The subprocess imports every module it needs by its
subpath.

## Layout

```text
packages/apps/protocol/
├── src/
│   ├── index.ts              exports the control frames, the contract builders, `implement`,
│   │                         the sanitizer and the secure fields
│   ├── contracts/
│   │   └── hostContract/     the app→host contract: index.ts, email.ts, livechat.ts, message.ts, role.ts, room.ts, runtime.ts, shared.ts, user.ts
│   ├── framing/
│   │   ├── control.ts        _zPING / _zPONG + isControlFrame
│   │   ├── errors.ts         the error codes and the data shape of each
│   │   └── jsonrpc.ts        envelopes, factories, guards
│   ├── rpc/
│   │   ├── contract.ts       the builders and the contract types
│   │   ├── server.ts         implement, call and dispatch
│   │   └── client.ts         createClient and the Wire type
│   └── serialization/
│       ├── sanitizer.ts      strips functions and App instances before a send
│       └── secureFields.ts   the marker, the descriptor and the mapper
├── tests/
│   ├── contracts/            hostContract.test.ts
│   ├── framing/              control.test.ts, errors.test.ts, jsonrpc.test.ts
│   ├── rpc/                  client.test.ts, contract.test.ts, server.test.ts
│   ├── serialization/        sanitizer.test.ts
│   └── types/                client.types.ts, contract.types.ts, server.types.ts
├── tsconfig.json
├── tsconfig-tests.json
├── tsconfig-types-test.json
└── README.md
```

Run the tests with `yarn test:protocol`. Typecheck them with `yarn typecheck:protocol-tests`, and check the types with `yarn typecheck:types`.

Constraints on what may live here:

- **This project builds first**, so it cannot import `AppBridges` or any other host module.
- **The subprocess imports by subpath**, not through the `src/index.ts` barrel, so it loads only
  the modules it needs.

Everything here compiles `strict: true`, unlike the host and `base-runtime`.

[ADR 0014](../../../docs/adr/0014-apps-subprocess-protocol.md) records the decisions.
