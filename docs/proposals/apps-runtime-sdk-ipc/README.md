# Delivery plan: a contract for app→host calls, implemented by the host

**Status: delivery plan.** The decisions live in
[ADR 0014](../../adr/0014-apps-subprocess-protocol.md); decisions 18–23 cover the app→host
contract. This document holds the design detail that the implementation needs, a worked example,
and the delivery stack.

## TL;DR

`protocol/` declares a **contract**: an explicit list of procedures. Each procedure has a dotted
path, a kind, an input schema and an output type. The host **implements** the contract: it binds
one handler to each procedure, and a missing or extra handler is a compile error. The subprocess
calls the host through a **client** that it types from the contract with an `import type` only.

The host dispatches a request with one map lookup on the procedure path. It never splits a method
string, never resolves a bridge by name and never looks up a method on a bridge instance. A bridge
method with no procedure cannot be reached.

This is the contract-first model of oRPC (`oc` plus `implement`), built in-house in `protocol/` on
top of the JSON-RPC envelope from
[ADR 0004](../../adr/0004-in-house-jsonrpc-types-plain-msgpack-envelopes.md).

Two more parts copy oRPC:

- **One middleware signature.** A middleware gets the context, the path, the procedure, the input
  and `next`. It applies to all procedures or to one procedure.
- **`call` apart from `dispatch`.** `call` runs one procedure and throws. `dispatch` converts
  between the JSON-RPC envelope and `call`.

Declared errors and a local client are not part of this plan. See *Not scheduled*.

## Design

### The pieces and where they live

| Piece | Location | Imported by |
| --- | --- | --- |
| Contract builders — `request`, `notification`, `type<T>`, `shaped<T>` | `protocol/src/rpc/contract.ts` | the contract modules |
| The app→host contract — paths, kinds, Zod input schemas, output types | `protocol/src/contracts/hostContract/` | host, value import; `base-runtime`, `import type` only |
| `implement`, middleware, `call` and `dispatch` | `protocol/src/rpc/server.ts` | host, value import |
| The client | `protocol/src/rpc/client.ts` — zero dependencies | `base-runtime`, value import |
| The implementation — one handler per procedure, plus middleware | `src/server/runtime/hostContract/` | the controller |
| The client instance | `base-runtime/src/lib/host.ts` | the accessors |

`protocol/` owns the machinery and the contract. The contract knows nothing about bridges, so
`protocol/` still builds first. The implementation references `AppBridges`, so it lives in the host
project.

`base-runtime` gets the full contract from `protocol/` and nothing from the host project. The client
module must not import `rpc/server.ts` or the contract values, and the runtime imports the client by
its subpath, not through the `protocol/` barrel. So Zod stays out of the subprocess, which
is the intent of ADR 0014 decision 12.

### The contract

```ts
// protocol/src/contracts/hostContract/message.ts
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';

export const message = {
	addReaction: request({
		input: z.strictObject({ messageId: z.string(), userId: z.string(), reaction: ReactionSchema }),
		output: type<void>(),
	}),

	getById: request({
		input: z.strictObject({ messageId: z.string() }),
		output: type<IMessage | undefined>(),
	}),
};

// protocol/src/contracts/hostContract/index.ts
export const hostContract = {
	message,
	room,
	livechat,
	http,
	appResource,
	runtime, // runtime.ready, runtime.log, runtime.unhandledRejection, runtime.uncaughtException — all notification()
	// …
};

export type HostContract = typeof hostContract;
```

- **The input is one named object, not a positional tuple.** JSON-RPC 2.0 allows `params` as an
  object. Named fields make each schema readable, and they remove the positional problem of caller
  identity (ADR 0014 decision 14).
- **Every input schema is closed** (`z.strictObject`, never `z.object`). `z.object` removes an
  unknown key without an error. With `z.strictObject`, an `appId` key that the procedure does not
  declare fails validation with `-32602`.
- **The builder sets the kind.** `request(…)` expects a response. `notification(…)` does not, and
  its output is `void` (ADR 0014 decision 7).
- **`type<T>()` is a phantom.** It carries the output type and has no runtime content. Outputs are
  not validated, because host→app traffic is self-sent (ADR 0014 decision 10).
- **The contract compiles `strict: true`.** It can state `IMessage | undefined` where the bridge
  signature says `Promise<IMessage>` but returns `undefined` when a permission check fails.
- **A procedure path is not a bridge name.** The contract does not mention bridges at all. The
  handler for `message.addReaction` decides which bridge method it calls.

### Declared errors

Declared errors wait until a procedure needs one. The contract has no `errors` field, and the
taxonomy of ADR 0014 decision 6 has no code for one. See *Not scheduled*.

### Paths and field names

The first migration derives every path and every field name from the bridge method by one rule. A
reviewer can then map each procedure back to one bridge method without a lookup table.

- **The domain** is the getter name without `get` and `Bridge`, in camelCase:
  `getLivechatBridge` → `livechat`. A leading acronym goes to lower case: `getOAuthAppsBridge` →
  `oauthApps`.
- **The procedure** is the method name without `do`, in camelCase: `doAddReaction` →
  `message.addReaction`.
- **A field** has the name of the parameter in the bridge method signature in
  `packages/apps/src/server/bridges/`. An optional parameter becomes an optional field.
- **The caller-identity `appId` parameter has no field.** The handler supplies it from `ctx.appId`.
- **An `appId` parameter that the app supplies becomes `targetAppId`.** This applies to the three
  `moderation` procedures and to `user.deleteUsersCreatedByApp`. So no input schema declares a field
  named `appId`, and an `appId` key in `params` always fails validation.

Two bridge methods do not follow the naming of the others. Their procedures get a corrected name:

| Bridge method | Procedure |
| --- | --- |
| `getOAuthAppsBridge:doGetByid` | `oauthApps.getById` |
| `getLivechatBridge:do_fetchLivechatRoomMessages` | `livechat.fetchLivechatRoomMessages` |

The rule gives 125 distinct paths for the 125 emitted pairs. A better name than the rule gives, for
a path or for a field, is a separate change after the migration. For example, `uid` in
`user.getUserUnreadMessageCount` becomes `userId` only in that later change.

### Domain objects in the input: `shaped<T>()`

Some procedures take a whole Apps-Engine object: `message.create` takes an `IMessage`, and
`room.create` takes an `IRoom`. ADR 0014 decision 13 splits the work. The contract checks only the
fields that the call depends on, and the converters validate the domain object. `shaped<T>()`
expresses that split:

```ts
// protocol/src/rpc/contract.ts (excerpt)

/**
 * A domain object checked only on the fields that the call depends on, and typed as the full
 * Apps-Engine interface. The converters validate the rest.
 */
export const shaped =
	<T>() =>
	<S extends { [K in keyof T]?: z.ZodType }>(shape: S & { [K in Exclude<keyof S, keyof T>]: never }): z.ZodType<T> =>
		z.looseObject(shape as z.ZodRawShape) as unknown as z.ZodType<T>;
```

- **At runtime, it is a `z.looseObject`.** It checks the listed fields and keeps every other field.
  A nested value that it does not check, for example a `Date`, reaches the handler as the same
  object.
- **At compile time, its type is `T`.** A plain `z.looseObject` cannot do this: its inferred type
  has an index signature, and TypeScript does not let an interface such as `IMessage` fill one. The
  runtime call then fails with `TS2322`, with `strict: true` and with `strict: false`.
- **A key that `T` does not have is a compile error.** `shaped<IMessage>()({ rooom: Ref })` does not
  compile.
- **It does not check a field schema against the field type.** `shaped<IMessage>()({ room: z.number() })`
  compiles. The cast is deliberate, and the review of each contract entry must cover it.
- **Only the listed fields are checked.** A field that the host uses for routing, for an
  authorization decision or in a database query must be listed. For `IMessage`, that means `room.id`
  and `sender.id`. `message.update` lists `id` and `editor` instead, because the message updater
  sends a change set with no room and no sender.

The [`benchmarks/`](./benchmarks/README.md) directory has the probes behind these claims.

### The implementation

```ts
// src/server/runtime/hostContract/message.ts
export const messageHandlers: Handlers<HostContract['message'], HostContext> = {
	addReaction: ({ ctx, input }) =>
		ctx.bridges.getMessageBridge().doAddReaction(input.messageId, input.userId, input.reaction, ctx.appId),

	getById: ({ ctx, input }) => ctx.bridges.getMessageBridge().doGetById(input.messageId, ctx.appId),
};

// src/server/runtime/hostContract/index.ts
export const hostImplementation = implement(hostContract, {
	message: messageHandlers,
	room: roomHandlers,
	// …
});
```

- `Handlers<C, Ctx>` is a mapped type over one contract domain. It requires one handler per
  procedure, types `input` with `z.infer` from the schema, and checks the handler return type
  against the declared output. A missing key, an extra key or a wrong return type is a compile error in
  `typecheck:default`.
- **A handler gets `{ ctx, input, path }`.** `path` is the dotted path.
- `Handlers<>` stays a mapped type. The implementer tree of oRPC
  (`implement(contract).$context<Ctx>()`, then `.use(…).handler(…)` on each leaf) is not copied.
  See *Rejected alternatives*.
- **The handler calls the `do*` method**, so the permission checks in the bridge base classes stay
  in force.
- The first migration binds one procedure to one bridge method. Nothing in the contract requires
  that.

### Dispatch

`implement` flattens the contract **once, at module load**, into a `Map<string, Procedure>` keyed
by the dotted path (`'message.addReaction'`). It throws on a duplicate path at the same time. One
implementation serves every subprocess, so the flattening runs once per host process.

The wire method is the dotted path verbatim. The dispatcher never splits it.

The implementation has two entry points, as oRPC separates `call` from its transport adapters.
`call` knows procedures and knows nothing about JSON-RPC. `dispatch` knows JSON-RPC and uses `call`.

```ts
// in protocol/src/rpc/server.ts

// Runs one procedure. Throws on every failure.
async call(path, params: unknown, ctx) {
	const proc = registry.get(path);
	if (!proc) throw new UnknownProcedureError(path);
	const parsed = proc.input.safeParse(params);
	if (!parsed.success) throw new InputError(parsed.error.issues);
	return proc.run({ ctx, input: parsed.data, path }); // middleware, then handler
}

// Called by the controller for every inbound request or notification.
async dispatch(message, ctx) {
	const proc = registry.get(message.method);
	if (proc && proc.kind !== kindOf(message)) return error(-32600);        // request vs notification
	try {
		const value = await this.call(message.method, message.params, ctx);
		return kindOf(message) === 'request' ? success(message.id, value ?? null) : undefined;
	} catch (e) {
		return error(codeFor(e), dataFor(e));
	}
}
```

`codeFor` is the only place that maps an error to a wire code:

| Thrown error | Code | `data` |
| --- | --- | --- |
| `UnknownProcedureError` | `-32601` | the path |
| `InputError` | `-32602` | the Zod issues |
| an error with `code === -32070` | `-32070` | `{ name }` |
| anything else | `-32000` | the `data` shape that B declares |

- **The kind check stays in `dispatch`.** The kind is a property of the envelope. A local call has
  no envelope.
- **A test calls `call` directly.** It then checks a handler, its middleware and its validation
  without an envelope. A test calls `dispatch` to check the codes.

The `switch` over notification names in `handleIncomingMessage` went in C. The controller calls
`dispatch` for every method that does not start with `bridges:`, and sends what it returns.
`handleBridgeMessage` and the `bridges:` prefix check go in E.

### Context and caller identity

The controller builds one context per subprocess:

```ts
type HostContext = {
	appId: string;                    // from appPackage.info.id — the connection knows it
	bridges: AppBridges;
	debug: debug.Debugger;
	onReady: () => void;              // the runtime hooks that C adds
	onLog: (params: unknown[]) => void;
	onUnhandledError: (kind: UnhandledErrorKind, error: string) => Promise<void> | void;
};
```

D2 adds `getAppResourceBridge(): AppResourceBridge` and `isRestarting(): boolean` with the
`appResource` domain.

`HostContext` is a host type. The contract does not know it, so `Handlers` takes it as a parameter.

Caller identity comes only from `ctx.appId`. It never crosses the wire, and the `'APP_ID'` sentinel
goes away. ADR 0014 decision 14 names three cases. The contract shows which inputs carry an
app id, and the handler shows where the caller identity goes. Each pair below is the contract entry,
then its handler:

```ts
// caller identity — no appId in the input; the handler takes it from the context
getById: request({ input: z.strictObject({ messageId: z.string() }), output: type<IMessage | undefined>() }),
getById: ({ ctx, input }) => ctx.bridges.getMessageBridge().doGetById(input.messageId, ctx.appId),

// nested identity — the schema has no appId; the handler adds it. This closes the doCall gap.
call: request({ input: HttpCallInput, output: type<IHttpResponse>() }),
call: ({ ctx, input }) => ctx.bridges.getHttpBridge().doCall({ ...input, appId: ctx.appId }),

// app-supplied argument — a named input field, so the capability is explicit in the contract
report: request({
	input: z.strictObject({ messageId: z.string(), description: z.string(), userId: z.string(), targetAppId: z.string() }),
	output: type<void>(),
}),
report: ({ input, ctx }) =>
	ctx.bridges.getModerationBridge().doReport(input.messageId, input.description, input.userId, input.targetAppId),
```

A `shaped<T>()` object keeps the keys it does not list, so an app id can travel inside one. When
the host method reads it, the handler replaces it with `ctx.appId` or removes it. D1 has two such
cases: the external id of `livechat.resolveVisitor` and `livechat.updateVisitorExternalId`, whose
handlers remove the key, and the descriptor of `user.create`, whose handler replaces a key that the
app sends. D2 has five: `http.call`, `oauthApps.update` and `appResource.registerOutboundProvider`,
whose handlers set the app id, `uiInteraction.notifyUser`, whose handler sets the app id of the
interaction and of its view, and the `scheduler` procedures, whose handlers make the suffix of a job id name the caller.

### Middleware

A middleware wraps a handler. It replaces the cross-cutting logic that `handleBridgeMessage` keeps
inline today. Middleware is host behavior, so it lives in the implementation, not in the contract.

The signature follows oRPC middleware, without the context extension:

```ts
type Middleware<Ctx> = (options: {
	ctx: Ctx;
	path: string;
	procedure: Procedure;
	input: unknown; // already validated
	next: () => Promise<unknown>;
}) => Promise<unknown>;
```

- **A middleware applies at one of two levels.** `implement(contract, handlers, { use: [m] })`
  applies `m` to every procedure. `use(m, handler)` applies it to one procedure. There is no
  domain level, because no procedure needs one.
- **The order is fixed.** The `implement` level runs first, then the procedure level, then the
  handler. Input validation runs before all middleware.
- **A middleware can skip the handler.** It returns a value without a call to `next`.
- **A middleware cannot change `ctx`.** oRPC lets a middleware extend the context with
  `next({ context })`. The handlers are one line each, so this plan leaves that out.

The two middlewares of the first migration:

- **Restart suppression (D2).** `skipWhileRestarting` and `ctx.isRestarting()` arrive with the
  `appResource` domain in D2. `AppResourceBridge.REGISTRATION_METHODS` and the
  `this.state === 'restarting'` check move into one `skipWhileRestarting` middleware:
  `({ ctx, next }) => (ctx.isRestarting() ? null : next())`. Each of the eight registration
  handlers declares it: `provideSlashCommand: use(skipWhileRestarting, handler)`. The guarded set is
  then visible on the handlers, and the name-keyed `Set` goes away.
- **Debug logs** move to a middleware at the `implement` level. It reads `path` from its options.

### The client

```ts
// base-runtime/src/lib/host.ts
import type { HostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import { createClient, type Client } from '@rocket.chat/apps/protocol/dist/rpc/client';

export type HostClient = Client<HostContract>;
export const createHostClient = (
	send: typeof Messenger.sendRequest,
	notify: typeof Messenger.sendNotification = Messenger.sendNotification,
): HostClient =>
	createClient<HostContract>({
		request: (message) => send(message),
		notify: (message) => notify(message),
	});

// base-runtime/src/lib/accessors/modify/MessageUpdater.ts
await this.host.request('message.addReaction', { messageId, userId, reaction });
```

- `request` takes a path from the union of request paths in the contract. A wrong path, a missing
  field or a wrong field type is a compile error in `typecheck:base-runtime`.
- The return type is the declared output. The `bridgeCall<T>` type arguments and the `as string`
  casts in `ModifyCreator` go away.
- The client is a plain function with a path argument, not a `Proxy`.
- Accessors take a `HostClient` instead of `senderFn`. `createRecordingSender` wraps the transport
  under the client, so the existing tests keep their shape.
- `formatErrorResponse` moves into the client, where `bridgeCall` applies it today.

### Schema library

The contract uses **Zod**, and the dispatcher validates with `safeParse`. There is no AJV and no
JSON Schema step.

- **One schema library for the apps code.** The converter codecs in
  `apps/meteor/server/modules/apps/converters/` and the schemas in `core-typings` already use Zod.
  Zod enters `packages/apps` with C, at `~4.6.6`, the version that `apps/meteor` and `core-typings` use.
- **The handler gets a clean copy.** `safeParse` returns a new object with only the declared keys.
- **Zod stays in the host.** The runtime imports the contract with `import type` only, so the
  subprocess does not load Zod.
- **No schema sharing with the converters.** They live in `apps/meteor`, which `protocol/` cannot
  import. The `core-typings` schemas describe Rocket.Chat shapes (`IRoom`); the wire carries
  Apps-Engine shapes (`IAppsRoom`). ADR 0014 decision 13 keeps deep domain objects in the
  converters anyway.

Two measurements back this choice. The scripts and the steps to run them are in
[`benchmarks/`](./benchmarks/README.md).

| Measurement | Result |
| --- | --- |
| Inference with `strict: false`, Zod 4.3 (patch 6) and TypeBox 0.34.33 | Both keep a required field required. A missing field is a compile error with `strict: true` and with `strict: false` |
| Validation of an `addReaction` input, Node, 2 million iterations | AJV compiled 17.6 ns, Zod `safeParse` 48.6 ns, `structuredClone` of the same request 1782 ns |

Zod adds about 30 ns to a bridge call whose serialization alone costs about 1.8 µs. The speed gap
does not justify AJV (ADR 0014 decision 11).

## Worked example: `message.create`

This example follows one procedure through the contract, the host and the runtime. It replaces
`bridgeCall(this.senderFn, 'getMessageBridge', 'doCreate', result, 'APP_ID')` in
`ModifyCreator._finishMessage`.

### In `protocol/`

```text
packages/apps/protocol/src/
├── rpc/
│   ├── contract.ts          request(), notification(), type<T>(), shaped<T>()   — Zod, host only
│   ├── server.ts            implement(), Handlers<>, call(), dispatch()         — Zod, host only
│   └── client.ts            createClient(), Client<>                            — zero deps, runtime
└── contracts/
    └── hostContract/
        ├── index.ts         hostContract and type HostContract
        ├── shared.ts        Ref and other small reusable schemas
        └── message.ts       the `message` domain
```

```ts
// protocol/src/contracts/hostContract/shared.ts
export const Ref = z.looseObject({ id: z.string() });
```

```ts
// protocol/src/contracts/hostContract/message.ts
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';

import { request, shaped, type } from '../../rpc/contract';
import { Ref } from './shared';

const MessageInput = shaped<IMessage>()({ room: Ref, sender: Ref });

export const message = {
	create: request({
		input: z.strictObject({ message: MessageInput }),
		output: type<string | undefined>(), // undefined when the app lacks message.write
	}),
	// addReaction, getById, update, …
};
```

### In the host

```ts
// src/server/runtime/hostContract/message.ts
import type { HostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const messageHandlers: Handlers<HostContract['message'], HostContext> = {
	create: ({ ctx, input }) => ctx.bridges.getMessageBridge().doCreate(input.message, ctx.appId),
	// …
};
```

```ts
// src/server/runtime/hostContract/index.ts
export const hostImplementation = implement(hostContract, {
	message: messageHandlers,
	// … one entry per contract domain; a missing one is a compile error
});
```

```ts
// BaseRuntimeSubprocessController.ts — replaces the notification switch; handleBridgeMessage stays until E
// in the constructor
this.hostContext = {
	appId: appPackage.info.id,
	bridges: this.bridges,
	debug: this.debug,
	onReady: () => this.emit('ready'),
	onLog: (params) => console.log('SUBPROCESS LOG', params),
	onUnhandledError: (kind, error) => this.logUnhandledError(kind, error),
};

private async handleIncomingMessage(message: jsonrpc.NotificationObject | jsonrpc.RequestObject): Promise<void> {
	if (message.method.startsWith('bridges:')) {
		// the legacy path: handleBridgeMessage, answered through this.messenger.send
		return;
	}

	const response = await hostImplementation.dispatch(message, this.hostContext);

	if (response) {
		this.messenger.send(response);
	}
}
```

### In the runtime

```ts
// base-runtime/src/lib/accessors/modify/ModifyCreator.ts
constructor(private readonly host: HostClient) {}

private async _finishMessage(builder: IMessageBuilder): Promise<string> {
	const result = builder.getMessage();
	delete result.id;

	if (!result.sender?.id) {
		const appUser = await this.host.request('user.getAppUser', {});

		if (!appUser) {
			throw new Error('Invalid sender assigned to the message.');
		}

		result.sender = appUser;
	}

	if (result.blocks?.length) {
		result.blocks = UIHelper.assignIds(result.blocks, AppObjectRegistry.get('id') || '');
	}

	const createdMessageId = await this.host.request('message.create', { message: result });

	return String(createdMessageId);
}
```

The call no longer has the `'APP_ID'` argument, the `as string` cast, the `as IUser` cast, or the
bridge and method names as strings. The migration keeps today's result: `String(undefined)` still
gives `'undefined'` when the permission check fails.

### On the wire

```js
// app → host
{ jsonrpc: '2.0', id: 'k3', method: 'message.create',
  params: { message: { room: { id: 'GENERAL', … }, sender: { id: 'u1', … }, text: 'hi', blocks: [ … ] } } }

// host → app
{ jsonrpc: '2.0', id: 'k3', result: 'x8Fq2…' }
```

### What the example shows

- **The output type shows a current bug.** `MessageBridge.doCreate` declares `Promise<string>`, but
  it returns `undefined` when the permission check fails. `ModifyCreator` then returns
  `String(undefined)`, which is `'undefined'`, as the message id. The contract declares
  `string | undefined`. `base-runtime` compiles `strict: false`, so the compiler does not force the
  check yet. A `throw` here is a behavior change for apps. It ships as its own `fix(apps)` pull
  request on `develop`, outside the stack, and the migration of the `message` domain (D1) keeps
  today's result.
- **The fallback to the app user stays in the runtime.** The handler could set the sender to the app
  user when the message has none, because a procedure does not have to match one bridge method.
  That removes one round trip, but it moves logic across the boundary, so this plan does not do
  it.
- **A procedure with no input takes `{}`.** Every input is an object. The client can make `input`
  optional when the schema has no fields. PR C does this: a procedure whose fields are all
  optional takes no params argument.

## Rejected alternatives

- **A router defined in the host, typed by `typeof appRouter`** (the tRPC model). It keeps each
  declaration next to its handler and infers the output types. It was rejected for four reasons:
  - The inferred outputs copy the bridge signatures, which are wrong when a permission check fails.
  - `typecheck:base-runtime` would depend on the host's emitted `.d.ts`, and on `typeof appRouter`
    being nameable in it.
  - It works in one direction only. The same model for host→app needs a router in `base-runtime`,
    and the host would have to import `base-runtime` types, which ADR 0001 forbids. A contract in
    `protocol/` serves both directions.
  - It moves the schemas out of `protocol/`, against ADR 0014 decision 12, for no gain.
- **The `@trpc/server` / `@trpc/client` libraries.** tRPC documents `strict: true` as a
  requirement, and the host and `base-runtime` compile `strict: false`. tRPC also has its own wire
  format and error model, which would replace the JSON-RPC envelope that ADR 0004 just built.
- **The oRPC libraries** (`@orpc/contract` and `@orpc/server`, 1.15.3). A probe shows that
  `strict: false` and the JSON-RPC envelope do not block them: exhaustiveness holds under
  `strict: false`, and `call()` needs no transport. They were rejected for other reasons:
  - `@orpc/contract` alone gives only the builders, which are about 60 lines here. `implement`,
    middleware and `call` are in `@orpc/server`, which pulls 10 `@orpc/*` packages, including the
    fetch, node, fastify and AWS Lambda adapters.
  - It has no notification kind, no check for closed inputs and no `shaped<T>()`. These stay
    in-house anyway.
  - A validation failure throws `ORPCError('BAD_REQUEST')`, and `dispatch` must convert it to
    `-32602`.
  - With `skipLibCheck: false`, `tsc` fails on the missing `@opentelemetry/api` declarations.
  - Its client type is a nested proxy, not a path function.
  - A 1.x library with v2 changes announced in its types puts all 125 handlers on its upgrade path.
- **The oRPC implementer tree** (`implement(contract).$context<Ctx>()`, then `.use().handler()` on
  each leaf). It is the most complex type in oRPC, and a missing handler gives a long
  `Lazyable<Procedure<…>>` error. The mapped `Handlers<>` type gives the same checks with a shorter
  error.
- **Context extension in middleware** (`next({ context })`). Each handler is one line, so a
  narrowed context gains nothing.
- **Host behavior in procedure meta** (`meta: { skipWhileRestarting: true }`). The contract then
  states host behavior. The *Middleware* rule keeps host behavior in the implementation.
- **TypeBox with AJV.** It avoids a conversion step and a JSON Schema draft mismatch, which exist
  only if Zod feeds AJV. Its speed gain over Zod is too small to matter (see *Schema library*). It
  would add TypeBox as a new direct dependency, next to the Zod that the apps code already uses.
- **A `Proxy` client** (`host.message.addReaction(input)`). It rebuilds the dotted path from
  property access at runtime. It is sugar, and it can come later without a wire change.
- **An exhaustiveness check against `AppBridges`.** It is the property that keeps the 30 unused
  methods reachable. The contract must be the surface, not a mirror of the bridges.

## Costs and risks

- **Output types are written by hand.** Each of the 125 procedures declares a `type<T>()`. The
  host compiler checks every handler against it, so a wrong declaration fails `typecheck:default`
  instead of drifting.
- **Nullability is not checked at the use sites yet.** The contract compiles `strict: true`, but
  the host and `base-runtime` compile `strict: false`. Both erase `| undefined` when they read the
  contract types. So the handler check and the client check ignore nullability until each project
  moves to `strict`. The contract states the truth now, and each side gains the check when it
  moves.
- **`protocol/` gains a type dependency on `@rocket.chat/apps-engine`.** The output types and the
  domain schemas use its definitions. `packages/apps` already depends on it, and the imports are
  type-only. The `apps-engine` declarations compile in `protocol/` under `strict: true`: a probe
  that imports `IMessage`, `IRoom`, `IUser`, `IHttpResponse` and `ILivechatRoom` by their
  `definition/*` subpaths type-checks with `skipLibCheck` on and off.
- **`shaped<T>()` is an unchecked cast on the field schemas.** It checks the key names, not the
  schema of each field. A reviewer must compare the listed fields with `T`.
- **Output types versus the wire.** The sanitizer drops functions and `App` instances, and
  structured clone drops class prototypes. The client should type the output as `Wire<T>`, a mapped
  type that removes function members, instead of `T`. PR C does this.

## Sequence

No PR mixes a pure refactor with a behavior change. Each PR is green on its own. The PRs form a
stack, and the squash merges need `git rebase --onto` from the old tip of the parent.

| PR | Concern | ADR 0014 | Depends on | Status |
| --- | --- | --- | --- | --- |
| A | Protocol extraction: the fourth tsc project, the control frames, the serialization move, the JSON-RPC envelope move, ADR 0014 and this plan | 2, 3, 4, 8 | `develop` | **This PR** |
| B | A closed set of error codes: `1000` retired in favor of `-32601` / `-32602`, declared `data` shapes, and a throw that escapes the bridge dispatch answers `-32000` | 6 | A | Open |
| C | Contract dispatch: the RPC machinery with its first caller, the controller switch-over (the legacy `handleBridgeMessage` stays as the fallback), the `runtime.*` notifications and the `email` and `role` domains, the round-trip test | 7, 10, 12, 13, 14, 17, 18, 19, 21, 22, 23 | B | Ready for review (draft) |
| D1 | Migrate 4 domains (`message`, `room`, `user`, `livechat`): 61 procedures | 18, 19 | C | Ready for review (draft) |
| D2 | Migrate the 16 remaining domains: 61 procedures, including `appResource` with `skipWhileRestarting` | 19, 22 | C | Open |
| E | Closed host surface: delete the legacy path (`handleBridgeMessage`, `bridgeCall`, `BridgeName`, `REGISTRATION_METHODS`, the `bridges:` prefix and every `'APP_ID'` literal). The 30 undeclared `do*` methods become unreachable | 16 | D1, D2 | Open. It carries the security change and the only changeset (`@rocket.chat/apps`: patch) |

D1 and D2 are siblings on C. They merge in either order, and the second one to merge rebases over a
conflict in the two domain lists.

The 125 emitted `(bridge, method)` pairs add up as 3 + 61 + 61. C migrates 3 (`email` has 1 and
`role` has 2). D1 migrates 61 (`livechat` 22, `room` 18, `user` 12, `message` 9). D2 migrates 61 in
16 domains. The 22 bridges are the 4 of D1, the 16 of D2, `email` and `role`.

### Two things the sequence depends on

- **Each domain migrates on both sides in one PR.** A procedure takes a named object; the legacy
  path takes a positional array with `'APP_ID'`. An accessor switches from `bridgeCall` to
  `host.request` in the same PR that declares and implements its procedure. No version skew
  ([ADR 0014, *Context*](../../adr/0014-apps-subprocess-protocol.md#no-version-skew)) makes this
  safe.
- **The legacy fallback keeps today's exposure until E, and no longer.** From C to D2 the reflection
  path still serves every `bridges:*` method, which is the current behavior. E is the point where
  the surface shrinks from 155 methods to the declared set, and it must be the last step of the
  app→host work, not a clean-up for later.

### Not scheduled

These have no pull request in the stack. Each is a follow-up in ADR 0014.

- **Host→app flattening** (ADR 0014 decision 9) and **the listener injection table** (decision 15).
  Neither depends on the contract. The injection table also touches code that other open pull
  requests change.
- **Host→app on the same machinery.** A host→app contract, `AppContract`, in `protocol/`,
  implemented by `base-runtime` and called by the host, would replace the method-string dispatch on
  the subprocess side too. It needs the flattened method set first. The contract model is what makes
  it possible without either side importing the other.
- **Declared errors** (follow-up 9). A procedure declares the errors that its handler throws, as
  oRPC does with `oc.errors({ … })`. It waits until a procedure needs one.
- **A local client and a validating sender.** The round-trip test of decision 17 covers their paths
  and adds the serialization, so C has that one harness.

## Surface being covered

- **App→host, emitted today:** 125 `(bridge, method)` pairs across 22 bridges, called from 39 files
  in `base-runtime/src`. The largest domains are `livechat` (22), `room` (18), `appResource` (15),
  `user` (12) and `message` (9).
- **App→host, reachable today but not emitted:** 30 of the 155 `public do*` methods. 19 of the 30
  sit on host-internal bridges. They get no procedure. If an
  accessor needs one later, it gets a procedure in the PR that adds the accessor.
- **App→host notifications:** `runtime.ready` (params `{}`), `runtime.log` (params
  `{ params: [...] }`), `runtime.unhandledRejection` and `runtime.uncaughtException` (params
  `{ error }`), as procedures of the `runtime` domain; and `_zPONG`, which stays a bare control frame.
- **Host→app:** unchanged by this plan — see *Not scheduled*.
