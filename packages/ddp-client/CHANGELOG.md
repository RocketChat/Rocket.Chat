# @rocket.chat/ddp-client

## 3.1.0-rc.0

### Minor Changes

- ([#42724](https://github.com/RocketChat/Rocket.Chat/pull/42724)) Adds native video calls in Matrix-federated rooms: with `Federation_Service_MatrixRTC_Enabled` on, members of every homeserver in the room join the same call, each publishing on their own server's LiveKit, and Rocket.Chat and Element Call users see and hear each other, including raised hands and reactions

### Patch Changes

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 40cac0206778fe60a356714d17a154d64ec5b94e, 5ce096236dc797e68367d426f381c7ed44a64d5d, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 58815c925c28e14d63c570151e12472053ac8339, 82f01ad1a303a877af8a0cb932479231edc42485, 65872262bb2e868a9bdfe522d01e6774b4cca308, 54acc30540137cabee6079ae7b19e856e44f796e, d24d8e4a58ae65cc7362ffdb83596657a9aa352b, 94ecba685551918b25379bd883f0aeaaf7f61c06, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, 21c641fc23169830ff923a19268b1d896208a46d]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/rest-typings@9.2.0-rc.0
  - @rocket.chat/ui-kit@4.0.0-rc.0

  </details>

## 3.0.0

### Patch Changes

- ([#43611](https://github.com/RocketChat/Rocket.Chat/pull/43611)) Fixes the Livechat widget no longer showing new messages after a network outage longer than about a minute; the widget now keeps trying to reconnect until the server is reachable again

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac, 46cba6391140d334aecbe764a0fc3341feb27ce9, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/rest-typings@9.1.0
  - @rocket.chat/media-signaling@1.5.0
  - @rocket.chat/ui-kit@3.0.0

  </details>

## 3.0.0-rc.0

### Patch Changes

- ([#43611](https://github.com/RocketChat/Rocket.Chat/pull/43611)) Fixes the Livechat widget no longer showing new messages after a network outage longer than about a minute; the widget now keeps trying to reconnect until the server is reachable again

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac, 46cba6391140d334aecbe764a0fc3341feb27ce9, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/rest-typings@9.1.0-rc.0
  - @rocket.chat/media-signaling@1.5.0-rc.0
  - @rocket.chat/ui-kit@3.0.0-rc.0

  </details>

## 2.0.0

### Major Changes

- ([#41948](https://github.com/RocketChat/Rocket.Chat/pull/41948)) Removes the deprecated `query` and `fields` REST API parameters, along with the `ALLOW_UNSAFE_QUERY_AND_FIELDS_API_PARAMS` environment variable that re-enabled them. Deprecated in 6.3.0 and disabled by default since 7.0.0, they let callers run raw MongoDB queries and projections against the database.

  Endpoints that validate their query string now reject both with `400 error-invalid-params` instead of ignoring them; the few without validation keep accepting and ignoring them. `users.create` likewise rejects a `fields` property in its body. `channels.online` and `groups.online` now require `_id`. On `users.list`, fields outside the default projection — `customFields`, `utcOffset`, `nickname`, `bio`, `statusText`, `federated` and `freeSwitchExtension` — are no longer reachable in bulk; use `users.info` instead. Callers should move to the dedicated filter parameters each endpoint exposes, such as `name`, `type`, `_id` and `text`.

### Minor Changes

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Changes the reconnection strategy to an exponential backoff with jitter, capped at 30 seconds, and makes `DDPSDK.create` and `RocketchatSdkLegacyImpl.create` keep reconnecting by default (`retryCount: Infinity`, `retryTime: 1000`) instead of giving up after one retry at 100 ms. `LivechatClientImpl` keeps its own defaults (3 retries from 10 seconds).

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `encode`, `decode` and `WebSocket` options to `DDPSDK.create` and `DDPSDK.createAndConnect`, next to `retryCount` and `retryTime`, so clients can use EJSON or a custom WebSocket without reaching into the SDK internals. `LivechatClientImpl.create` and `RocketchatSdkLegacyImpl.create` share the same factory: they now also log in again after a reconnection, log the account out when the server refuses the token on that login, and send the account's credentials with REST calls.

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `account.setCredentials()` to adopt a login made outside the SDK and `account.clearCredentials()` to forget the logged-in user locally

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds the `inFlightMethods` option (`'reject'` by default, or `'resend'`) to choose whether method calls lost with the connection reject or are sent again after the reconnection's login, and the `logoutOnRefusedResume` option (`true` by default) to keep the account logged in when the server refuses the token after a reconnection. Only a refusal (a 401/403 answer) logs the account out; other failures of that login keep it. `connection.close()` now rejects every pending call.

- ([#42979](https://github.com/RocketChat/Rocket.Chat/pull/42979)) Exposes the connection's reconnection attempt count and when the next attempt is due (`retryCount`, `nextRetryAt`).

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `Subscription.onStop(listener)`, called with the reason when the server stops a subscription or stream

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `sdk.publish(name, key, ...args)` to emit events on streams that accept them from clients, typed from `StreamerEvents`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `connection.whenConnected()`, which resolves once the connection is established

### Patch Changes

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `client.call()` and `client.callWithOptions()` sending `[null]` as the parameters of a call made without parameters or callback

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the heartbeat timers and a pending reconnect timer that kept running after `connection.close()`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `connection.connect()` never settling when the socket closes before the DDP handshake, and the process crashing on an unreachable server when the `ws` package provides `WebSocket`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes method calls hanging forever when the connection drops before their result arrives. They now reject with `ConnectionLostError`, and calls queued behind a lost `login` are sent after the reconnection instead of staying blocked.

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `RocketchatSdkLegacyImpl` never restoring subscriptions after a reconnection and `unsubscribeAll()` unsubscribing from nothing

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the Livechat client ignoring a visitor token set through `credentials.token`, `onQueuePositionChange` subscribing without the visitor token, and visitor endpoints throwing synchronously instead of rejecting when there is no token

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes subscriptions stopped by the server: a `nosub` without an error no longer counts as ready, a subscription stopped after it was ready is no longer kept and resent on every reconnection, and `Subscription.onChange` now fires on every change instead of only the first

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes subscriptions restored after a reconnection being refused because they went out before the new login, and the session staying "logged in" with a token the server refused during that login. A refused token now logs the account out (`onLogout` fires) instead of surfacing as an unhandled rejection.

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `sdk.rest` calls failing when the SDK is created with a `ws(s)://` URL, and the socket path doubling when the URL already ends with `/websocket`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes stream callbacks firing once per listener for each event when the same stream key is listened to more than once: `sdk.stream` now shares one server subscription per stream key and unsubscribes when its last listener stops

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the login token expiry becoming an invalid date when the client decodes EJSON, and `loginWithToken` resolving with the raw server result instead of its declared `{ id, token, tokenExpires: Date }`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `client.callAsync` and `client.callAsyncWithOptions` returning `any` for the methods declared in `ServerMethods`; they now resolve with the declared return type

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the published typings depending on `@rocket.chat/ui-kit` without declaring it, and on Node.js types for a timer field

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `account.user` taking the id and username of other users' documents the server publishes once logged in, instead of only the logged-in user's

- ([#43036](https://github.com/RocketChat/Rocket.Chat/pull/43036)) Fixes UI Kit buttons in messages sending the clicker's credentials to an endpoint other than the app's interaction endpoint when their `appId` is not a valid app ID

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 9e401e55fbd71b95dc7c4b273024219ce2564856, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, bb69cb6c2e190cc3dffe33c3970f0e7c706d24a1, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, 9a520fcd54321e154374182698c825aa09e87cc7, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, c3e4da2025942803ddcf19f5298fe707e37bf9c4, a39b03fe5c248079365162e31994e1dece63e7c2, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, bb586dc723b3dccdf725d28f530b28cfa857020a, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/rest-typings@9.0.0
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/ui-kit@2.0.0
  - @rocket.chat/media-signaling@1.4.0

  </details>

## 2.0.0-rc.0

### Major Changes

- ([#41948](https://github.com/RocketChat/Rocket.Chat/pull/41948)) Removes the deprecated `query` and `fields` REST API parameters, along with the `ALLOW_UNSAFE_QUERY_AND_FIELDS_API_PARAMS` environment variable that re-enabled them. Deprecated in 6.3.0 and disabled by default since 7.0.0, they let callers run raw MongoDB queries and projections against the database.

  Endpoints that validate their query string now reject both with `400 error-invalid-params` instead of ignoring them; the few without validation keep accepting and ignoring them. `users.create` likewise rejects a `fields` property in its body. `channels.online` and `groups.online` now require `_id`. On `users.list`, fields outside the default projection — `customFields`, `utcOffset`, `nickname`, `bio`, `statusText`, `federated` and `freeSwitchExtension` — are no longer reachable in bulk; use `users.info` instead. Callers should move to the dedicated filter parameters each endpoint exposes, such as `name`, `type`, `_id` and `text`.

### Minor Changes

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Changes the reconnection strategy to an exponential backoff with jitter, capped at 30 seconds, and makes `DDPSDK.create` and `RocketchatSdkLegacyImpl.create` keep reconnecting by default (`retryCount: Infinity`, `retryTime: 1000`) instead of giving up after one retry at 100 ms. `LivechatClientImpl` keeps its own defaults (3 retries from 10 seconds).

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `encode`, `decode` and `WebSocket` options to `DDPSDK.create` and `DDPSDK.createAndConnect`, next to `retryCount` and `retryTime`, so clients can use EJSON or a custom WebSocket without reaching into the SDK internals. `LivechatClientImpl.create` and `RocketchatSdkLegacyImpl.create` share the same factory: they now also log in again after a reconnection, log the account out when the server refuses the token on that login, and send the account's credentials with REST calls.

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `account.setCredentials()` to adopt a login made outside the SDK and `account.clearCredentials()` to forget the logged-in user locally

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds the `inFlightMethods` option (`'reject'` by default, or `'resend'`) to choose whether method calls lost with the connection reject or are sent again after the reconnection's login, and the `logoutOnRefusedResume` option (`true` by default) to keep the account logged in when the server refuses the token after a reconnection. Only a refusal (a 401/403 answer) logs the account out; other failures of that login keep it. `connection.close()` now rejects every pending call.

- ([#42979](https://github.com/RocketChat/Rocket.Chat/pull/42979)) Exposes the connection's reconnection attempt count and when the next attempt is due (`retryCount`, `nextRetryAt`).

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `Subscription.onStop(listener)`, called with the reason when the server stops a subscription or stream

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `sdk.publish(name, key, ...args)` to emit events on streams that accept them from clients, typed from `StreamerEvents`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Adds `connection.whenConnected()`, which resolves once the connection is established

### Patch Changes

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `client.call()` and `client.callWithOptions()` sending `[null]` as the parameters of a call made without parameters or callback

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the heartbeat timers and a pending reconnect timer that kept running after `connection.close()`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `connection.connect()` never settling when the socket closes before the DDP handshake, and the process crashing on an unreachable server when the `ws` package provides `WebSocket`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes method calls hanging forever when the connection drops before their result arrives. They now reject with `ConnectionLostError`, and calls queued behind a lost `login` are sent after the reconnection instead of staying blocked.

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `RocketchatSdkLegacyImpl` never restoring subscriptions after a reconnection and `unsubscribeAll()` unsubscribing from nothing

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the Livechat client ignoring a visitor token set through `credentials.token`, `onQueuePositionChange` subscribing without the visitor token, and visitor endpoints throwing synchronously instead of rejecting when there is no token

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes subscriptions stopped by the server: a `nosub` without an error no longer counts as ready, a subscription stopped after it was ready is no longer kept and resent on every reconnection, and `Subscription.onChange` now fires on every change instead of only the first

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes subscriptions restored after a reconnection being refused because they went out before the new login, and the session staying "logged in" with a token the server refused during that login. A refused token now logs the account out (`onLogout` fires) instead of surfacing as an unhandled rejection.

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `sdk.rest` calls failing when the SDK is created with a `ws(s)://` URL, and the socket path doubling when the URL already ends with `/websocket`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes stream callbacks firing once per listener for each event when the same stream key is listened to more than once: `sdk.stream` now shares one server subscription per stream key and unsubscribes when its last listener stops

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the login token expiry becoming an invalid date when the client decodes EJSON, and `loginWithToken` resolving with the raw server result instead of its declared `{ id, token, tokenExpires: Date }`

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `client.callAsync` and `client.callAsyncWithOptions` returning `any` for the methods declared in `ServerMethods`; they now resolve with the declared return type

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the published typings depending on `@rocket.chat/ui-kit` without declaring it, and on Node.js types for a timer field

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes `account.user` taking the id and username of other users' documents the server publishes once logged in, instead of only the logged-in user's

- ([#43036](https://github.com/RocketChat/Rocket.Chat/pull/43036)) Fixes UI Kit buttons in messages sending the clicker's credentials to an endpoint other than the app's interaction endpoint when their `appId` is not a valid app ID

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 9e401e55fbd71b95dc7c4b273024219ce2564856, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, bb69cb6c2e190cc3dffe33c3970f0e7c706d24a1, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, 9a520fcd54321e154374182698c825aa09e87cc7, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, c3e4da2025942803ddcf19f5298fe707e37bf9c4, a39b03fe5c248079365162e31994e1dece63e7c2, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, bb586dc723b3dccdf725d28f530b28cfa857020a, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/rest-typings@9.0.0-rc.0
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/ui-kit@2.0.0-rc.0
  - @rocket.chat/media-signaling@1.4.0-rc.0
  - @rocket.chat/api-client@0.2.57

  </details>

## 1.2.0

### Minor Changes

- ([#41657](https://github.com/RocketChat/Rocket.Chat/pull/41657)) Gives a video conference a chat that outlives it, and a window of its own to hold both — behind a new Premium setting, **`VideoConf_Conference_Window_Enabled`**, which is **off by default**.

  Nothing below happens until an administrator turns that setting on. With it off, calls behave exactly as they did before: the provider's own page opens in a tab, an incoming call is a popup over the screen, a direct call rings from the room and waits there, and no new request is made of the server. The setting is also independent of `VideoConf_Enable_Persistent_Chat`, which keeps meaning only what it always meant — a discussion or thread per call — so a workspace already running persistent chat sees no change either until the new setting is turned on.

  With it on:

  Joining a conference opens a dedicated call window at `/conference/:id` — the provider's call beside the conference's chat, with the people on the call in a panel of their own — instead of handing the user off to the provider's page. A preflight screen opens first: it is where the camera and microphone are chosen, where whoever started a group call can name it, and where confirming is what actually creates the call, so a call nobody confirmed leaves no message, no ring and no history behind. Closing the window reports leaving, and a call nobody is left in ends by itself.

  Where a call's chat lives becomes a choice. `VideoConf_Persistent_Chat_Mode`, editable only with both the call window and persistent chat on, either puts the chat in a thread off the call's message — listed under the call's name — or leaves it in the room, with the discussion per call that persistent chat has always created. The thread is Rocket.Chat's own chat panel rather than anything the provider supplies, so it applies whoever runs the media, an iframed provider included. Turning the window off puts the answer back to the discussion whatever the mode was left at, so a workspace already running persistent chat is left exactly where it was.

  Adding someone to a conference makes them a member of the **conference** rather than putting them in a room. Membership authorizes joining the call alongside room access, so a person from outside the conference's room can join without being handed the room's history — and whether they can read the chat becomes a separate question, surfaced once it matters with a choice of how to resolve it: bring them into the room, or move the chat to a discussion. `video-conference.info` reports the members who can't read it and `POST /v1/video-conference.share-chat` applies the remedy; `video-conference.add-participants` takes the call and the usernames to add, and returns the ids it added.

  An incoming call is no longer a popup demanding an answer. It is the first item of a list of the calls running now — behind a navigation-bar button — where it can be accepted, turned down, or silenced and left ringing while the user finishes what they were doing. That list is also how a call is reached when its ring was missed entirely, which a one-shot ring in a room of more than ten people always is (`GET /v1/video-conference.joinable`).

  Conferences appear in the personal Call History from the moment they start, as `ongoing`, settling per member into `ended` or `not-answered` when the call stops — so a call that was declined or never answered is still in the log, and still joinable from it. The room's own call list stops counting members who were added but never joined.

  New endpoints: `video-conference.decline` (recorded against the caller's own membership, never ending the call for anyone else), `.leave`, `.ring` (to try someone again — a ring is one-shot, so there was previously no second attempt), `.rename` and `.share-chat`. A single `video-conference.updated` stream event tells an open call window that the conference it is showing has changed.

### Patch Changes

- <details><summary>Updated dependencies [3e51ba30e3d48a418adb3bfa1bd41fa69cf636e9, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525]:</summary>
  - @rocket.chat/media-signaling@1.3.0
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/rest-typings@8.9.0
  - @rocket.chat/api-client@0.2.57

  </details>

## 1.2.0-rc.0

### Minor Changes

- ([#41657](https://github.com/RocketChat/Rocket.Chat/pull/41657)) Gives a video conference a chat that outlives it, and a window of its own to hold both — behind a new Premium setting, **`VideoConf_Conference_Window_Enabled`**, which is **off by default**.

  Nothing below happens until an administrator turns that setting on. With it off, calls behave exactly as they did before: the provider's own page opens in a tab, an incoming call is a popup over the screen, a direct call rings from the room and waits there, and no new request is made of the server. The setting is also independent of `VideoConf_Enable_Persistent_Chat`, which keeps meaning only what it always meant — a discussion or thread per call — so a workspace already running persistent chat sees no change either until the new setting is turned on.

  With it on:

  Joining a conference opens a dedicated call window at `/conference/:id` — the provider's call beside the conference's chat, with the people on the call in a panel of their own — instead of handing the user off to the provider's page. A preflight screen opens first: it is where the camera and microphone are chosen, where whoever started a group call can name it, and where confirming is what actually creates the call, so a call nobody confirmed leaves no message, no ring and no history behind. Closing the window reports leaving, and a call nobody is left in ends by itself.

  Where a call's chat lives becomes a choice. `VideoConf_Persistent_Chat_Mode`, editable only with both the call window and persistent chat on, either puts the chat in a thread off the call's message — listed under the call's name — or leaves it in the room, with the discussion per call that persistent chat has always created. The thread is Rocket.Chat's own chat panel rather than anything the provider supplies, so it applies whoever runs the media, an iframed provider included. Turning the window off puts the answer back to the discussion whatever the mode was left at, so a workspace already running persistent chat is left exactly where it was.

  Adding someone to a conference makes them a member of the **conference** rather than putting them in a room. Membership authorizes joining the call alongside room access, so a person from outside the conference's room can join without being handed the room's history — and whether they can read the chat becomes a separate question, surfaced once it matters with a choice of how to resolve it: bring them into the room, or move the chat to a discussion. `video-conference.info` reports the members who can't read it and `POST /v1/video-conference.share-chat` applies the remedy; `video-conference.add-participants` takes the call and the usernames to add, and returns the ids it added.

  An incoming call is no longer a popup demanding an answer. It is the first item of a list of the calls running now — behind a navigation-bar button — where it can be accepted, turned down, or silenced and left ringing while the user finishes what they were doing. That list is also how a call is reached when its ring was missed entirely, which a one-shot ring in a room of more than ten people always is (`GET /v1/video-conference.joinable`).

  Conferences appear in the personal Call History from the moment they start, as `ongoing`, settling per member into `ended` or `not-answered` when the call stops — so a call that was declined or never answered is still in the log, and still joinable from it. The room's own call list stops counting members who were added but never joined.

  New endpoints: `video-conference.decline` (recorded against the caller's own membership, never ending the call for anyone else), `.leave`, `.ring` (to try someone again — a ring is one-shot, so there was previously no second attempt), `.rename` and `.share-chat`. A single `video-conference.updated` stream event tells an open call window that the conference it is showing has changed.

### Patch Changes

- <details><summary>Updated dependencies [3e51ba30e3d48a418adb3bfa1bd41fa69cf636e9, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525]:</summary>
  - @rocket.chat/media-signaling@1.3.0-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/rest-typings@8.9.0-rc.0
  - @rocket.chat/api-client@0.2.57-rc.0

  </details>

## 1.1.2

### Patch Changes

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 7b7f88ffa061d72db8297e9e62d72c3ab94603ab, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 7f9592dc92567993f41d0e3510ecc9c00637a4cc]:</summary>
  - @rocket.chat/rest-typings@8.8.0
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/media-signaling@1.2.0

  </details>

## 1.1.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 7b7f88ffa061d72db8297e9e62d72c3ab94603ab, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 7f9592dc92567993f41d0e3510ecc9c00637a4cc]:</summary>
  - @rocket.chat/rest-typings@8.8.0-rc.0
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/media-signaling@1.2.0-rc.0
  - @rocket.chat/api-client@0.2.56
  - @rocket.chat/emitter@0.33.0

  </details>

## 1.1.1

### Patch Changes

- <details><summary>Updated dependencies [ebc9c17b6ba63ee754320eadfba20c024c53c18f, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53, 5d5edd8520ddb424bd336e3ec802c1f4a4e7d1ce]:</summary>
  - @rocket.chat/media-signaling@1.1.0
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/rest-typings@8.6.0

  </details>

## 1.1.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [ebc9c17b6ba63ee754320eadfba20c024c53c18f, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/media-signaling@1.1.0-rc.0
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/rest-typings@8.6.0-rc.0

  </details>

## 1.1.0

### Minor Changes

- ([#40442](https://github.com/RocketChat/Rocket.Chat/pull/40442)) Add lifecycle event handlers to `Account`: `onLogin`, `onLogout`, `onEmailVerificationLink`, and `onPageLoadLogin`. `onLogin` / `onLogout` fire on `uid` transitions (the setter now emits only when the value changes, so a single login or logout produces exactly one callback). `onEmailVerificationLink` and `onPageLoadLogin` are convenience wrappers around new `Emitter` events of the same names — fire them externally with `account.emit('emailVerificationLink', token)` / `account.emit('pageLoadLogin', loginAttempt)`. The bridge from Meteor's accounts-base lives in the consumer (`apps/meteor/client`) so the package stays Meteor-independent. All four handlers return an unsubscribe function.

### Patch Changes

- ([#40307](https://github.com/RocketChat/Rocket.Chat/pull/40307)) Make `Connection.connect()` and `Connection.reconnect()` idempotent. Previously they rejected with `Error('Connection in progress')` when called while a connection was already in flight or established. Because the internal retry timer (`ws.onclose` → `setTimeout(() => void this.reconnect(), …)`) fires with no `.catch`, that rejection surfaced as an unhandled rejection at the page level whenever an external caller (e.g. an SDK consumer's bootstrap path) won the race against the timer. While `status === 'connecting'`, both methods now return the in-flight handshake promise so a later `failed` payload still propagates to every caller instead of being masked by a synthesized success; while `status === 'connected'` they resolve with `true`. The timer also no-ops when the connection has already been re-established, and a stale `ws.onclose` from a replaced socket no longer clobbers the new socket's status or schedules a redundant retry.

- ([#40307](https://github.com/RocketChat/Rocket.Chat/pull/40307)) Reset `Connection.retryCount` to zero on a successful (re)connection. The counter was only ever incremented (in `ws.onclose`), never zeroed, so the retry budget was monotonically consumed across the connection's lifetime. With the default budget of `1`, any chain of two close events — for example the SDK reconnecting after a server force-logout, then the client running a follow-up `Meteor.logout()` whose server handler closes the WS again — drained the budget; the second close handler bailed at `retryCount >= retryOptions.retryCount` and the SDK stayed permanently disconnected. Method frames already in the dispatcher queue (e.g. a fresh `login` retry from the consumer) stayed queued forever.

- ([#40307](https://github.com/RocketChat/Rocket.Chat/pull/40307)) Fix `DDPDispatcher` dropping non-method frames (connect, sub, unsub, ping, pong) when a `wait` block is at the head of the queue. Previously every payload flowed through the same wait-serialization path: a `connect` frame dispatched after a `wait: true` method (e.g. `login`) would be queued in a new non-wait block but never actually sent, wedging the DDP handshake — the socket stayed open, the server never replied `connected`, and any caller awaiting the connection hung. Non-method payloads now bypass the queue and emit immediately; wait-method serialization between methods is unchanged.

- <details><summary>Updated dependencies [4c3984593017d59edd631bf8ae4f35f9d3c3db36, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/rest-typings@8.5.0
  - @rocket.chat/core-typings@8.5.0

  </details>

## 1.1.0-rc.0

### Minor Changes

- ([#40442](https://github.com/RocketChat/Rocket.Chat/pull/40442)) Add lifecycle event handlers to `Account`: `onLogin`, `onLogout`, `onEmailVerificationLink`, and `onPageLoadLogin`. `onLogin` / `onLogout` fire on `uid` transitions (the setter now emits only when the value changes, so a single login or logout produces exactly one callback). `onEmailVerificationLink` and `onPageLoadLogin` are convenience wrappers around new `Emitter` events of the same names — fire them externally with `account.emit('emailVerificationLink', token)` / `account.emit('pageLoadLogin', loginAttempt)`. The bridge from Meteor's accounts-base lives in the consumer (`apps/meteor/client`) so the package stays Meteor-independent. All four handlers return an unsubscribe function.

### Patch Changes

- ([#40307](https://github.com/RocketChat/Rocket.Chat/pull/40307)) Make `Connection.connect()` and `Connection.reconnect()` idempotent. Previously they rejected with `Error('Connection in progress')` when called while a connection was already in flight or established. Because the internal retry timer (`ws.onclose` → `setTimeout(() => void this.reconnect(), …)`) fires with no `.catch`, that rejection surfaced as an unhandled rejection at the page level whenever an external caller (e.g. an SDK consumer's bootstrap path) won the race against the timer. While `status === 'connecting'`, both methods now return the in-flight handshake promise so a later `failed` payload still propagates to every caller instead of being masked by a synthesized success; while `status === 'connected'` they resolve with `true`. The timer also no-ops when the connection has already been re-established, and a stale `ws.onclose` from a replaced socket no longer clobbers the new socket's status or schedules a redundant retry.

- ([#40307](https://github.com/RocketChat/Rocket.Chat/pull/40307)) Reset `Connection.retryCount` to zero on a successful (re)connection. The counter was only ever incremented (in `ws.onclose`), never zeroed, so the retry budget was monotonically consumed across the connection's lifetime. With the default budget of `1`, any chain of two close events — for example the SDK reconnecting after a server force-logout, then the client running a follow-up `Meteor.logout()` whose server handler closes the WS again — drained the budget; the second close handler bailed at `retryCount >= retryOptions.retryCount` and the SDK stayed permanently disconnected. Method frames already in the dispatcher queue (e.g. a fresh `login` retry from the consumer) stayed queued forever.

- ([#40307](https://github.com/RocketChat/Rocket.Chat/pull/40307)) Fix `DDPDispatcher` dropping non-method frames (connect, sub, unsub, ping, pong) when a `wait` block is at the head of the queue. Previously every payload flowed through the same wait-serialization path: a `connect` frame dispatched after a `wait: true` method (e.g. `login`) would be queued in a new non-wait block but never actually sent, wedging the DDP handshake — the socket stayed open, the server never replied `connected`, and any caller awaiting the connection hung. Non-method payloads now bypass the queue and emit immediately; wait-method serialization between methods is unchanged.

- <details><summary>Updated dependencies [4c3984593017d59edd631bf8ae4f35f9d3c3db36, ae9f740d6af20557eac61b4af902c868b4132b49, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/rest-typings@8.5.0-rc.0
  - @rocket.chat/core-typings@8.5.0-rc.0

  </details>

## 1.0.9

### Patch Changes

- <details><summary>Updated dependencies [2632182e429d337325fe3b1e28ea52ab12d99591, 21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/media-signaling@1.0.0
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/rest-typings@8.4.0
  - @rocket.chat/api-client@0.2.56

  </details>

## 1.0.9-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/rest-typings@8.4.0-rc.2
  - @rocket.chat/api-client@0.2.56-rc.2

  </details>

## 1.0.9-rc.1

### Patch Changes

- <details><summary>Updated dependencies [2632182e429d337325fe3b1e28ea52ab12d99591]:</summary>
  - @rocket.chat/media-signaling@1.0.0-rc.1
  - @rocket.chat/core-typings@8.4.0-rc.1
  - @rocket.chat/rest-typings@8.4.0-rc.1
  - @rocket.chat/api-client@0.2.56-rc.1

  </details>

## 1.0.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/rest-typings@8.3.2
  - @rocket.chat/api-client@0.2.55

  </details>

## 1.0.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/rest-typings@8.3.1
  - @rocket.chat/api-client@0.2.54

  </details>

## 1.0.9-rc.0

### Patch Changes

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/media-signaling@0.3.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/rest-typings@8.4.0-rc.0
  - @rocket.chat/api-client@0.2.54-rc.0

  </details>

## 1.0.6

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 1741a20dd86c353755becfc706cd9ad63df09cfa, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/rest-typings@8.3.0
  - @rocket.chat/media-signaling@0.2.0
  - @rocket.chat/core-typings@8.3.0
  - @rocket.chat/api-client@0.2.53

  </details>

## 1.0.6-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/rest-typings@8.3.0-rc.4
  - @rocket.chat/api-client@0.2.53-rc.4

  </details>

## 1.0.6-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/rest-typings@8.3.0-rc.3
  - @rocket.chat/api-client@0.2.53-rc.3

  </details>

## 1.0.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/rest-typings@8.3.0-rc.2
  - @rocket.chat/api-client@0.2.53-rc.2

  </details>

## 1.0.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/rest-typings@8.3.0-rc.1
  - @rocket.chat/api-client@0.2.53-rc.1

  </details>

## 1.0.6-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 1741a20dd86c353755becfc706cd9ad63df09cfa, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/rest-typings@8.3.0-rc.0
  - @rocket.chat/media-signaling@0.2.0-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0
  - @rocket.chat/api-client@0.2.53-rc.0

  </details>

## 1.0.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/rest-typings@8.2.1
  - @rocket.chat/api-client@0.2.52

  </details>

## 1.0.4

### Patch Changes

- ([#38616](https://github.com/RocketChat/Rocket.Chat/pull/38616)) Fixes device management logout not redirecting to login page.

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 88da141f3c2af6f91980c7ca8b8777161f99a068, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573]:</summary>
  - @rocket.chat/core-typings@8.2.0
  - @rocket.chat/rest-typings@8.2.0
  - @rocket.chat/api-client@0.2.51

  </details>

## 1.0.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/rest-typings@8.2.0-rc.2
  - @rocket.chat/api-client@0.2.51-rc.2

  </details>

## 1.0.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/rest-typings@8.2.0-rc.1
  - @rocket.chat/api-client@0.2.51-rc.1

  </details>

## 1.0.4-rc.0

### Patch Changes

- ([#38616](https://github.com/RocketChat/Rocket.Chat/pull/38616)) Fixes device management logout not redirecting to login page.

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 88da141f3c2af6f91980c7ca8b8777161f99a068, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573]:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.0
  - @rocket.chat/rest-typings@8.2.0-rc.0
  - @rocket.chat/api-client@0.2.51-rc.0

  </details>

## 1.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/rest-typings@8.1.1
  - @rocket.chat/api-client@0.2.50

  </details>

## 1.0.2

### Patch Changes

- <details><summary>Updated dependencies [fd319d58a621d66c20029fd962ddb24a1a24ecc3, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/rest-typings@8.1.0
  - @rocket.chat/core-typings@8.1.0
  - @rocket.chat/api-client@0.2.49

  </details>

## 1.0.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/rest-typings@8.1.0-rc.2
  - @rocket.chat/api-client@0.2.49-rc.2

  </details>

## 1.0.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies [fd319d58a621d66c20029fd962ddb24a1a24ecc3]:</summary>
  - @rocket.chat/rest-typings@8.1.0-rc.1
  - @rocket.chat/api-client@0.2.48-rc.1
  - @rocket.chat/core-typings@8.1.0-rc.1

  </details>

## 1.0.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/rest-typings@8.1.0-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.0
  - @rocket.chat/api-client@0.2.48-rc.0

  </details>

## 1.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.1
  - @rocket.chat/rest-typings@8.0.1
  - @rocket.chat/api-client@0.2.48

  </details>

## 1.0.0

### Major Changes

- ([#36836](https://github.com/RocketChat/Rocket.Chat/pull/36836)) Removes the deprecated livechat:getTagsList method

  Removes the deprecated livechat:getUnitsFromUser method

  Removes the deprecated livechat:getFirstRoomMessage method

  Removes the deprecated livechat:getDepartmentForwardRestrictions method

- ([#36871](https://github.com/RocketChat/Rocket.Chat/pull/36871)) Removes the `livechat:transfer` deprecated method
  Removes the `livechat/room.transfer` deprecated endpoint
  Creates the `livechat/visitor.department.transfer` for visitors department transfer use
- ([#37114](https://github.com/RocketChat/Rocket.Chat/pull/37114)) Removes stdout logging functionality, related components and settings

- ([#36828](https://github.com/RocketChat/Rocket.Chat/pull/36828)) Removes the deprecated `setUserPassword` method

### Minor Changes

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes deprecated VoIP from Omnichannel

### Patch Changes

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, 733c94b996204151f580de2dd7f3402124b70977, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, ae1e2faaeb6f7a086f8affde4c8a81e55e2a0e04, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/media-signaling@0.1.1
  - @rocket.chat/api-client@0.2.47

  </details>

## 1.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/rest-typings@8.0.0-rc.5
  - @rocket.chat/api-client@0.2.47-rc.5

  </details>

## 1.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/rest-typings@8.0.0-rc.4
  - @rocket.chat/api-client@0.2.47-rc.4

  </details>

## 1.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies [ae1e2faaeb6f7a086f8affde4c8a81e55e2a0e04]:</summary>
  - @rocket.chat/media-signaling@0.1.1-rc.1
  - @rocket.chat/core-typings@8.0.0-rc.3
  - @rocket.chat/rest-typings@8.0.0-rc.3
  - @rocket.chat/api-client@0.2.47-rc.3

  </details>

## 1.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/rest-typings@8.0.0-rc.2
  - @rocket.chat/api-client@0.2.47-rc.2

  </details>

## 1.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/rest-typings@8.0.0-rc.1
  - @rocket.chat/api-client@0.2.47-rc.1

  </details>

## 1.0.0-rc.0

### Major Changes

- ([#36836](https://github.com/RocketChat/Rocket.Chat/pull/36836)) Removes the deprecated livechat:getTagsList method

  Removes the deprecated livechat:getUnitsFromUser method

  Removes the deprecated livechat:getFirstRoomMessage method

  Removes the deprecated livechat:getDepartmentForwardRestrictions method

- ([#36871](https://github.com/RocketChat/Rocket.Chat/pull/36871)) Removes the `livechat:transfer` deprecated method
  Removes the `livechat/room.transfer` deprecated endpoint
  Creates the `livechat/visitor.department.transfer` for visitors department transfer use
- ([#37114](https://github.com/RocketChat/Rocket.Chat/pull/37114)) Removes stdout logging functionality, related components and settings

- ([#36828](https://github.com/RocketChat/Rocket.Chat/pull/36828)) Removes the deprecated `setUserPassword` method

### Minor Changes

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes deprecated VoIP from Omnichannel

### Patch Changes

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, 733c94b996204151f580de2dd7f3402124b70977, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.0
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/media-signaling@0.1.1-rc.0
  - @rocket.chat/api-client@0.2.47-rc.0

  </details>

## 0.3.46

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/rest-typings@7.13.2
  - @rocket.chat/api-client@0.2.46

  </details>

## 0.3.45

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/rest-typings@7.13.1
  - @rocket.chat/api-client@0.2.45

  </details>

## 0.3.44

### Patch Changes

- <details><summary>Updated dependencies [7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, fcb2d1f806c7f2f5c728ed2542cd1a73231a77fd, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/core-typings@7.13.0
  - @rocket.chat/media-signaling@0.1.0
  - @rocket.chat/rest-typings@7.13.0
  - @rocket.chat/api-client@0.2.44

  </details>

## 0.3.44-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/rest-typings@7.13.0-rc.2
  - @rocket.chat/api-client@0.2.44-rc.2

  </details>

## 0.3.44-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/rest-typings@7.13.0-rc.1
  - @rocket.chat/api-client@0.2.42-rc.1

  </details>

## 0.3.44-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, fcb2d1f806c7f2f5c728ed2542cd1a73231a77fd, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.0
  - @rocket.chat/media-signaling@0.1.0-rc.0
  - @rocket.chat/rest-typings@7.13.0-rc.0
  - @rocket.chat/api-client@0.2.42-rc.0

  </details>

## 0.3.43

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/rest-typings@7.12.2
  - @rocket.chat/api-client@0.2.43

  </details>

## 0.3.42

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.1
  - @rocket.chat/rest-typings@7.12.1
  - @rocket.chat/api-client@0.2.42

  </details>

## 0.3.41

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0
  - @rocket.chat/core-typings@7.12.0
  - @rocket.chat/api-client@0.2.41

  </details>

## 0.3.41-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/rest-typings@7.12.0-rc.4
  - @rocket.chat/api-client@0.2.41-rc.4

  </details>

## 0.3.41-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/rest-typings@7.12.0-rc.3
  - @rocket.chat/api-client@0.2.41-rc.3

  </details>

## 0.3.41-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/rest-typings@7.12.0-rc.2
  - @rocket.chat/api-client@0.2.41-rc.2

  </details>

## 0.3.41-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/rest-typings@7.12.0-rc.1
  - @rocket.chat/api-client@0.2.41-rc.1

  </details>

## 0.3.41-rc.0

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.0
  - @rocket.chat/core-typings@7.12.0-rc.0
  - @rocket.chat/api-client@0.2.41-rc.0

  </details>

## 0.3.40

### Patch Changes

- <details><summary>Updated dependencies [d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/rest-typings@7.11.0
  - @rocket.chat/core-typings@7.11.0
  - @rocket.chat/api-client@0.2.40

  </details>

## 0.3.40-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/rest-typings@7.11.0-rc.7
  - @rocket.chat/api-client@0.2.40-rc.7

  </details>

## 0.3.40-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/rest-typings@7.11.0-rc.6
  - @rocket.chat/api-client@0.2.39-rc.6

  </details>

## 0.3.39-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/rest-typings@7.11.0-rc.5
  - @rocket.chat/api-client@0.2.39-rc.5

  </details>

## 0.3.39-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/rest-typings@7.11.0-rc.4
  - @rocket.chat/api-client@0.2.39-rc.4

  </details>

## 0.3.39-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/rest-typings@7.11.0-rc.3
  - @rocket.chat/api-client@0.2.39-rc.3

  </details>

## 0.3.39-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/rest-typings@7.11.0-rc.2
  - @rocket.chat/api-client@0.2.38-rc.2
  </details>

## 0.3.39-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/rest-typings@7.11.0-rc.1
  - @rocket.chat/api-client@0.2.38-rc.1

  </details>

## 0.3.39-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0
  - @rocket.chat/api-client@0.2.38-rc.0

  </details>

## 0.3.39

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.2
  - @rocket.chat/rest-typings@7.10.2
  - @rocket.chat/api-client@0.2.39

  </details>

## 0.3.38

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.1
  - @rocket.chat/rest-typings@7.10.1
  - @rocket.chat/api-client@0.2.38
  </details>

## 0.3.37

### Patch Changes

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0
  - @rocket.chat/core-typings@7.10.0
  - @rocket.chat/api-client@0.2.37

  </details>

## 0.3.37-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.6
  - @rocket.chat/rest-typings@7.10.0-rc.6
  - @rocket.chat/api-client@0.2.37-rc.6

  </details>

## 0.3.37-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.5
  - @rocket.chat/rest-typings@7.10.0-rc.5
  - @rocket.chat/api-client@0.2.34-rc.5
  </details>

## 0.3.34-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.4
  - @rocket.chat/rest-typings@7.10.0-rc.4
  - @rocket.chat/api-client@0.2.34-rc.4
  </details>

## 0.3.34-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.3
  - @rocket.chat/rest-typings@7.10.0-rc.3
  - @rocket.chat/api-client@0.2.34-rc.3
  </details>

## 0.3.34-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.2
  - @rocket.chat/rest-typings@7.10.0-rc.2
  - @rocket.chat/api-client@0.2.34-rc.2

  </details>

## 0.3.34-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.1
  - @rocket.chat/rest-typings@7.10.0-rc.1
  - @rocket.chat/api-client@0.2.34-rc.1

  </details>

## 0.3.34-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.0
  - @rocket.chat/core-typings@7.10.0-rc.0
  - @rocket.chat/api-client@0.2.34-rc.0

  </details>

## 0.3.36

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.3
  - @rocket.chat/rest-typings@7.9.3
  - @rocket.chat/api-client@0.2.36
  </details>

## 0.3.35

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.2
  - @rocket.chat/rest-typings@7.9.2
  - @rocket.chat/api-client@0.2.35
  </details>

## 0.3.34

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/core-typings@7.9.1
    - @rocket.chat/rest-typings@7.9.1
    - @rocket.chat/api-client@0.2.34
  </details>

## 0.3.33

### Patch Changes

- ([#36099](https://github.com/RocketChat/Rocket.Chat/pull/36099)) Fixes missing UI updates after pruning messages with "Files only" enabled.

- <details><summary>Updated dependencies [0de9318f344b49cb4afbce6bf8b26f943346343d, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/rest-typings@7.9.0
  - @rocket.chat/core-typings@7.9.0
  - @rocket.chat/api-client@0.2.33

  </details>

## 0.3.33-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.2
  - @rocket.chat/rest-typings@7.9.0-rc.2
  - @rocket.chat/api-client@0.2.32-rc.2

  </details>

## 0.3.33-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.1
  - @rocket.chat/rest-typings@7.9.0-rc.1
  - @rocket.chat/api-client@0.2.32-rc.1

  </details>

## 0.3.33-rc.0

### Patch Changes

- ([#36099](https://github.com/RocketChat/Rocket.Chat/pull/36099)) Fixes missing UI updates after pruning messages with "Files only" enabled.

- <details><summary>Updated dependencies [0de9318f344b49cb4afbce6bf8b26f943346343d, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/rest-typings@7.9.0-rc.0
  - @rocket.chat/core-typings@7.9.0-rc.0
  - @rocket.chat/api-client@0.2.32-rc.0

  </details>

## 0.3.32

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.3
  - @rocket.chat/rest-typings@7.8.3
  - @rocket.chat/api-client@0.2.32

  </details>

## 0.3.31

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.2
  - @rocket.chat/rest-typings@7.8.2
  - @rocket.chat/api-client@0.2.31

  </details>

## 0.3.30

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.1
  - @rocket.chat/rest-typings@7.8.1
  - @rocket.chat/api-client@0.2.30

  </details>

## 0.3.29

### Patch Changes

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c, d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0
  - @rocket.chat/core-typings@7.8.0
  - @rocket.chat/api-client@0.2.29

  </details>

## 0.3.29-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.9
  - @rocket.chat/rest-typings@7.8.0-rc.9
  - @rocket.chat/api-client@0.2.29-rc.9

  </details>

## 0.3.26-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.8
  - @rocket.chat/rest-typings@7.8.0-rc.8
  - @rocket.chat/api-client@0.2.26-rc.8

  </details>

## 0.3.26-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.7
  - @rocket.chat/rest-typings@7.8.0-rc.7
  - @rocket.chat/api-client@0.2.26-rc.7

  </details>

## 0.3.26-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.6
  - @rocket.chat/rest-typings@7.8.0-rc.6
  - @rocket.chat/api-client@0.2.26-rc.6

  </details>

## 0.3.26-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.5
  - @rocket.chat/rest-typings@7.8.0-rc.5
  - @rocket.chat/api-client@0.2.26-rc.5

  </details>

## 0.3.26-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.4
  - @rocket.chat/rest-typings@7.8.0-rc.4
  - @rocket.chat/api-client@0.2.26-rc.4

  </details>

## 0.3.26-rc.3

### Patch Changes

- <details><summary>Updated dependencies [d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.3
  - @rocket.chat/api-client@0.2.26-rc.3
  - @rocket.chat/core-typings@7.8.0-rc.3

  </details>

## 0.3.26-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.2
  - @rocket.chat/rest-typings@7.8.0-rc.2
  - @rocket.chat/api-client@0.2.26-rc.2

  </details>

## 0.3.26-rc.1

## 0.3.29-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.1
  - @rocket.chat/rest-typings@7.8.0-rc.1
  - @rocket.chat/api-client@0.2.26-rc.1
  </details>

## 0.3.26-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.0
  - @rocket.chat/core-typings@7.8.0-rc.0
  - @rocket.chat/api-client@0.2.26-rc.0

  </details>

## 0.3.28

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.4
  - @rocket.chat/rest-typings@7.7.4
  - @rocket.chat/api-client@0.2.28
  </details>

## 0.3.27

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.3
  - @rocket.chat/rest-typings@7.7.3
  - @rocket.chat/api-client@0.2.27

  </details>

## 0.3.26

### Patch Changes

- <details><summary>Updated dependencies [8874a5aab72c962f213d128a54393d95f7dabef8]:</summary>
  - @rocket.chat/rest-typings@7.7.2
  - @rocket.chat/api-client@0.2.26
  - @rocket.chat/core-typings@7.7.2

  </details>

## 0.3.25

### Patch Changes

- <details><summary>Updated dependencies [016611917a86c738c22f7da4235e3ad38cf81e2a]:</summary>
  - @rocket.chat/rest-typings@7.7.1
  - @rocket.chat/api-client@0.2.25
  - @rocket.chat/core-typings@7.7.1

  </details>

## 0.3.24

### Patch Changes

- <details><summary>Updated dependencies [7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/rest-typings@7.7.0
  - @rocket.chat/api-client@0.2.24
  - @rocket.chat/core-typings@7.7.0

  </details>

## 0.3.24-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.6
  - @rocket.chat/rest-typings@7.7.0-rc.6
  - @rocket.chat/api-client@0.2.24-rc.6

  </details>

## 0.3.24-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.5
  - @rocket.chat/rest-typings@7.7.0-rc.5
  - @rocket.chat/api-client@0.2.24-rc.5

  </details>

## 0.3.24-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1-rc.4
  - @rocket.chat/rest-typings@7.7.1-rc.4
  - @rocket.chat/api-client@0.2.24-rc.4

  </details>

## 0.3.24-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.3
  - @rocket.chat/rest-typings@7.7.0-rc.3
  - @rocket.chat/api-client@0.2.22-rc.3
  </details>

## 0.3.24-rc.2

- @rocket.chat/core-typings@7.7.0-rc.2
- @rocket.chat/rest-typings@7.7.0-rc.2
- @rocket.chat/api-client@0.2.22-rc.2

</details>

## 0.3.24-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.1
  - @rocket.chat/rest-typings@7.7.0-rc.1
  - @rocket.chat/api-client@0.2.22-rc.1

  </details>

## 0.3.24-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/rest-typings@7.7.0-rc.0
  - @rocket.chat/api-client@0.2.22-rc.0
  - @rocket.chat/core-typings@7.7.0-rc.0

  </details>

## 0.3.23

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.2
  - @rocket.chat/rest-typings@7.6.2
  - @rocket.chat/api-client@0.2.23
  </details>

## 0.3.22

- @rocket.chat/core-typings@7.6.1
- @rocket.chat/rest-typings@7.6.1
- @rocket.chat/api-client@0.2.22

   </details>

## 0.3.21

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0
  - @rocket.chat/rest-typings@7.6.0
  - @rocket.chat/api-client@0.2.21

  </details>

## 0.3.21-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.8
  - @rocket.chat/rest-typings@7.6.0-rc.8
  - @rocket.chat/api-client@0.2.21-rc.8

  </details>

## 0.3.21-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.7
  - @rocket.chat/rest-typings@7.6.0-rc.7
  - @rocket.chat/api-client@0.2.21-rc.7

  </details>

## 0.3.21-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.6
  - @rocket.chat/rest-typings@7.6.0-rc.6
  - @rocket.chat/api-client@0.2.21-rc.6

  </details>

## 0.3.21-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.5
  - @rocket.chat/rest-typings@7.6.0-rc.5
  - @rocket.chat/api-client@0.2.21-rc.5

  </details>

## 0.3.21-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.4
  - @rocket.chat/rest-typings@7.6.0-rc.4
  - @rocket.chat/api-client@0.2.21-rc.4

  </details>

## 0.3.21-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.3
  - @rocket.chat/rest-typings@7.6.0-rc.3
  - @rocket.chat/api-client@0.2.21-rc.3

  </details>

## 0.3.21-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.2
  - @rocket.chat/rest-typings@7.6.0-rc.2
  - @rocket.chat/api-client@0.2.21-rc.2

  </details>

## 0.3.21-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.1
  - @rocket.chat/rest-typings@7.6.0-rc.1
  - @rocket.chat/api-client@0.2.20-rc.1

  </details>

## 0.3.21-rc.0

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.0
  - @rocket.chat/rest-typings@7.6.0-rc.0
  - @rocket.chat/api-client@0.2.20-rc.0

  </details>

## 0.3.20

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.1
  - @rocket.chat/rest-typings@7.5.1
  - @rocket.chat/api-client@0.2.20

  </details>

## 0.3.19

### Patch Changes

- ([#35328](https://github.com/RocketChat/Rocket.Chat/pull/35328)) Fixes livechat inquiries not routing to the manager queue when manual routing is enabled.

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, cc4111cf0b1458dd97369baf8969734f337650dc, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0
  - @rocket.chat/core-typings@7.5.0
  - @rocket.chat/api-client@0.2.19

  </details>

## 0.3.19-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.5
  - @rocket.chat/rest-typings@7.5.0-rc.5
  - @rocket.chat/api-client@0.2.19-rc.5

  </details>

## 0.3.19-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.4
  - @rocket.chat/rest-typings@7.5.0-rc.4
  - @rocket.chat/api-client@0.2.19-rc.4

  </details>

## 0.3.19-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.3
  - @rocket.chat/rest-typings@7.5.0-rc.3
  - @rocket.chat/api-client@0.2.19-rc.3

  </details>

## 0.3.19-rc.2

### Patch Changes

- <details><summary>Updated dependencies [cc4111cf0b1458dd97369baf8969734f337650dc]:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.2
  - @rocket.chat/api-client@0.2.19-rc.2
  - @rocket.chat/core-typings@7.5.0-rc.2

  </details>

## 0.3.19-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.1
  - @rocket.chat/rest-typings@7.5.0-rc.1
  - @rocket.chat/api-client@0.2.19-rc.1

  </details>

## 0.3.19-rc.0

### Patch Changes

- ([#35328](https://github.com/RocketChat/Rocket.Chat/pull/35328)) Fixes livechat inquiries not routing to the manager queue when manual routing is enabled.

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.0
  - @rocket.chat/core-typings@7.5.0-rc.0
  - @rocket.chat/api-client@0.2.18-rc.0

  </details>

## 0.3.18

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.1
  - @rocket.chat/rest-typings@7.4.1
  - @rocket.chat/api-client@0.2.18

  </details>

## 0.3.17

### Patch Changes

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0
  - @rocket.chat/core-typings@7.4.0
  - @rocket.chat/api-client@0.2.17

  </details>

## 0.3.17-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.5
  - @rocket.chat/rest-typings@7.4.0-rc.5
  - @rocket.chat/api-client@0.2.17-rc.5

  </details>

## 0.3.17-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.4
  - @rocket.chat/rest-typings@7.4.0-rc.4
  - @rocket.chat/api-client@0.2.17-rc.4

  </details>

## 0.3.16-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.3
  - @rocket.chat/rest-typings@7.4.0-rc.3
  - @rocket.chat/api-client@0.2.16-rc.3
  </details>

## 0.3.16-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.2
  - @rocket.chat/rest-typings@7.4.0-rc.2
  - @rocket.chat/api-client@0.2.16-rc.2

  </details>

## 0.3.16-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.1
  - @rocket.chat/rest-typings@7.4.0-rc.1
  - @rocket.chat/api-client@0.2.16-rc.1

  </details>

## 0.3.16-rc.0

### Patch Changes

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.0
  - @rocket.chat/core-typings@7.4.0-rc.0
  - @rocket.chat/api-client@0.2.14-rc.0

  </details>

## 0.3.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.3
  - @rocket.chat/rest-typings@7.3.3
  - @rocket.chat/api-client@0.2.16

  </details>

## 0.3.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.2
  - @rocket.chat/rest-typings@7.3.2
  - @rocket.chat/api-client@0.2.15

  </details>

## 0.3.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.1
  - @rocket.chat/rest-typings@7.3.1
  - @rocket.chat/api-client@0.2.14

  </details>

## 0.3.13

### Patch Changes

- <details><summary>Updated dependencies [c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, c0fa1c884cccab47f4e68dd81457c424cf176f11, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/rest-typings@7.3.0
  - @rocket.chat/core-typings@7.3.0
  - @rocket.chat/api-client@0.2.13

  </details>

## 0.3.13-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.5
  - @rocket.chat/rest-typings@7.3.0-rc.5
  - @rocket.chat/api-client@0.2.13-rc.5

  </details>

## 0.3.13-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.4
  - @rocket.chat/rest-typings@7.3.0-rc.4
  - @rocket.chat/api-client@0.2.13-rc.4

  </details>

## 0.3.13-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.3
  - @rocket.chat/rest-typings@7.3.0-rc.3
  - @rocket.chat/api-client@0.2.13-rc.3

  </details>

## 0.3.13-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.2
  - @rocket.chat/rest-typings@7.3.0-rc.2
  - @rocket.chat/api-client@0.2.13-rc.2

  </details>

## 0.3.13-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.1
  - @rocket.chat/rest-typings@7.3.0-rc.1
  - @rocket.chat/api-client@0.2.13-rc.1

  </details>

## 0.3.13-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/rest-typings@7.3.0-rc.0
  - @rocket.chat/core-typings@7.3.0-rc.0
  - @rocket.chat/api-client@0.2.13-rc.0

  </details>

## 0.3.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.1
  - @rocket.chat/rest-typings@7.2.1
  - @rocket.chat/api-client@0.2.12

  </details>

## 0.3.11

### Patch Changes

- <details><summary>Updated dependencies [b845fc0093cfaf59093d1e99ccaae77ab741354a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/rest-typings@7.2.0
  - @rocket.chat/core-typings@7.2.0
  - @rocket.chat/api-client@0.2.11

  </details>

## 0.3.11-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.3
  - @rocket.chat/rest-typings@7.2.0-rc.3
  - @rocket.chat/api-client@0.2.11-rc.3

  </details>

## 0.3.11-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.2
  - @rocket.chat/rest-typings@7.2.0-rc.2
  - @rocket.chat/api-client@0.2.11-rc.2

  </details>

## 0.3.11-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.1
  - @rocket.chat/rest-typings@7.2.0-rc.1
  - @rocket.chat/api-client@0.2.11-rc.1

  </details>

## 0.3.11-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b845fc0093cfaf59093d1e99ccaae77ab741354a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/rest-typings@7.2.0-rc.0
  - @rocket.chat/core-typings@7.2.0-rc.0
  - @rocket.chat/api-client@0.2.11-rc.0

  </details>

## 0.3.10

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, e7edeac3bdd22da0a04b8e873d5a008e249fb4be, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0
  - @rocket.chat/rest-typings@7.1.0
  - @rocket.chat/api-client@0.2.10

  </details>

## 0.3.10-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.3
  - @rocket.chat/rest-typings@7.1.0-rc.3
  - @rocket.chat/api-client@0.2.10-rc.3

  </details>

## 0.3.10-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.2
  - @rocket.chat/rest-typings@7.1.0-rc.2
  - @rocket.chat/api-client@0.2.10-rc.2

  </details>

## 0.3.10-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.1
  - @rocket.chat/rest-typings@7.1.0-rc.1
  - @rocket.chat/api-client@0.2.10-rc.1

  </details>

## 0.3.10-rc.0

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, e7edeac3bdd22da0a04b8e873d5a008e249fb4be, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.0
  - @rocket.chat/rest-typings@7.1.0-rc.0
  - @rocket.chat/api-client@0.2.10-rc.0

  </details>

## 0.3.9

### Patch Changes

- ([#33328](https://github.com/RocketChat/Rocket.Chat/pull/33328)) Allows authorized users to reset the encryption key for end-to-end encrypted rooms. This aims to prevent situations where all users of a room have lost the encryption key, and as such, the access to the room.

- <details><summary>Updated dependencies [3395c8290b, 6b5b91fd14, d1e14a0a85, bcacbb1cee, b167db0b37, f4365b7dd4, b338807d76, bf05700542, 1bdfd201b1, 3ea02d3cc1, e3629e065b, b19ae4dbc7, 03d148524b, 3f9c3f1f52, 81998f3450, 2bc9692de0, 50943a02e8, 509143d6dd, fa501ecb53]:</summary>
  - @rocket.chat/rest-typings@7.0.0
  - @rocket.chat/core-typings@7.0.0
  - @rocket.chat/api-client@0.2.9

  </details>

## 0.3.9-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.6
  - @rocket.chat/rest-typings@7.0.0-rc.6
  - @rocket.chat/api-client@0.2.9-rc.6

  </details>

## 0.3.9-rc.5

### Patch Changes

- <details><summary>Updated dependencies [d1e14a0a85, bf05700542, 1bdfd201b1, 2bc9692de0]:</summary>
  - @rocket.chat/rest-typings@7.0.0-rc.5
  - @rocket.chat/api-client@0.2.9-rc.5
  - @rocket.chat/core-typings@7.0.0-rc.5

  </details>

## 0.3.9-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.4
  - @rocket.chat/rest-typings@7.0.0-rc.4
  - @rocket.chat/api-client@0.2.9-rc.4

  </details>

## 0.3.9-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.3
  - @rocket.chat/rest-typings@7.0.0-rc.3
  - @rocket.chat/api-client@0.2.9-rc.3

  </details>

## 0.3.9-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.2
  - @rocket.chat/rest-typings@7.0.0-rc.2
  - @rocket.chat/api-client@0.2.9-rc.2

  </details>

## 0.3.9-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.1
  - @rocket.chat/rest-typings@7.0.0-rc.1
  - @rocket.chat/api-client@0.2.9-rc.1

  </details>

## 0.3.9-rc.0

### Patch Changes

- ([#33328](https://github.com/RocketChat/Rocket.Chat/pull/33328)) Allows authorized users to reset the encryption key for end-to-end encrypted rooms. This aims to prevent situations where all users of a room have lost the encryption key, and as such, the access to the room.

- <details><summary>Updated dependencies [3395c8290b, 6b5b91fd14, 7726d68374, bcacbb1cee, b167db0b37, f4365b7dd4, b338807d76, 3ea02d3cc1, e3629e065b, b19ae4dbc7, 03d148524b, 3f9c3f1f52, 81998f3450, 50943a02e8, 509143d6dd, fa501ecb53]:</summary>
  - @rocket.chat/rest-typings@7.0.0-rc.0
  - @rocket.chat/core-typings@7.0.0-rc.0
  - @rocket.chat/api-client@0.2.9-rc.0

  </details>

## 0.3.8

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 9eaefdc892, 274f4f5881, 532f08819e, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/rest-typings@6.13.0
  - @rocket.chat/core-typings@6.13.0
  - @rocket.chat/api-client@0.2.8

  </details>

## 0.3.8-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.6
  - @rocket.chat/rest-typings@6.13.0-rc.6
  - @rocket.chat/api-client@0.2.8-rc.6

  </details>

## 0.3.8-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.5
  - @rocket.chat/rest-typings@6.13.0-rc.5
  - @rocket.chat/api-client@0.2.8-rc.5

  </details>

## 0.3.8-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.4
  - @rocket.chat/rest-typings@6.13.0-rc.4
  - @rocket.chat/api-client@0.2.8-rc.4

  </details>

## 0.3.8-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.3
  - @rocket.chat/rest-typings@6.13.0-rc.3
  - @rocket.chat/api-client@0.2.8-rc.3

  </details>

## 0.3.8-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.2
  - @rocket.chat/rest-typings@6.13.0-rc.2
  - @rocket.chat/api-client@0.2.8-rc.2

  </details>

## 0.3.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.1
  - @rocket.chat/rest-typings@6.13.0-rc.1
  - @rocket.chat/api-client@0.2.8-rc.1

  </details>

## 0.3.8-rc.0

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 9eaefdc892, 274f4f5881, 532f08819e, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/rest-typings@6.13.0-rc.0
  - @rocket.chat/core-typings@6.13.0-rc.0
  - @rocket.chat/api-client@0.2.7-rc.0

  </details>

## 0.3.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.1
  - @rocket.chat/rest-typings@6.12.1
  - @rocket.chat/api-client@0.2.7

  </details>

## 0.3.6

### Patch Changes

- <details><summary>Updated dependencies [b764c415dc, 7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/rest-typings@6.12.0
  - @rocket.chat/core-typings@6.12.0
  - @rocket.chat/api-client@0.2.6

  </details>

## 0.3.6-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.6
  - @rocket.chat/rest-typings@6.12.0-rc.6
  - @rocket.chat/api-client@0.2.6-rc.6

  </details>

## 0.3.6-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.5
  - @rocket.chat/rest-typings@6.12.0-rc.5
  - @rocket.chat/api-client@0.2.6-rc.5

  </details>

## 0.3.6-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.4
  - @rocket.chat/rest-typings@6.12.0-rc.4
  - @rocket.chat/api-client@0.2.6-rc.4

  </details>

## 0.3.6-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.3
  - @rocket.chat/rest-typings@6.12.0-rc.3
  - @rocket.chat/api-client@0.2.5-rc.3

  </details>

## 0.3.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.2
  - @rocket.chat/rest-typings@6.12.0-rc.2
  - @rocket.chat/api-client@0.2.5-rc.2

  </details>

## 0.3.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.1
  - @rocket.chat/rest-typings@6.12.0-rc.1
  - @rocket.chat/api-client@0.2.5-rc.1

  </details>

## 0.3.6-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b764c415dc, 7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/rest-typings@6.12.0-rc.0
  - @rocket.chat/core-typings@6.12.0-rc.0
  - @rocket.chat/api-client@0.2.4-rc.0

  </details>

## 0.3.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.2
  - @rocket.chat/api-client@0.2.5

  </details>

## 0.3.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.1
  - @rocket.chat/api-client@0.2.4

  </details>

## 0.3.3

### Patch Changes

- <details><summary>Updated dependencies [264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/rest-typings@6.11.0
  - @rocket.chat/api-client@0.2.3

  </details>

## 0.3.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.0-rc.6
  - @rocket.chat/api-client@0.2.3-rc.6

  </details>

## 0.3.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.0-rc.5
  - @rocket.chat/api-client@0.2.3-rc.5

  </details>

## 0.3.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.0-rc.4
  - @rocket.chat/api-client@0.2.3-rc.4

  </details>

## 0.3.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.0-rc.3
  - @rocket.chat/api-client@0.2.3-rc.3

  </details>

## 0.3.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.0-rc.2
  - @rocket.chat/api-client@0.2.3-rc.2

  </details>

## 0.3.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.11.0-rc.1
  - @rocket.chat/api-client@0.2.2-rc.1

  </details>

## 0.3.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/rest-typings@6.11.0-rc.0
  - @rocket.chat/api-client@0.2.2-rc.0

  </details>

## 0.3.2

### Patch Changes

- <details><summary>Updated dependencies [ca6a9d8de8, ca6a9d8de8, ca6a9d8de8, ca6a9d8de8]:</summary>
  - @rocket.chat/rest-typings@6.10.2
  - @rocket.chat/api-client@0.2.2

  </details>

## 0.3.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.1
  - @rocket.chat/api-client@0.2.1

  </details>

## 0.3.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [495628bce0, f75a2cb4bb, 07c4ca0621, 4f72d62aa7]:</summary>
  - @rocket.chat/rest-typings@6.10.0
  - @rocket.chat/api-client@0.2.0

  </details>

## 0.3.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.7
  - @rocket.chat/api-client@0.2.0-rc.7

  </details>

## 0.3.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.6
  - @rocket.chat/api-client@0.2.0-rc.6

  </details>

## 0.3.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.5
  - @rocket.chat/api-client@0.2.0-rc.5

  </details>

## 0.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.4
  - @rocket.chat/api-client@0.2.0-rc.4

  </details>

## 0.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.3
  - @rocket.chat/api-client@0.2.0-rc.3

  </details>

## 0.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.2
  - @rocket.chat/api-client@0.2.0-rc.2

  </details>

## 0.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.1
  - @rocket.chat/api-client@0.2.0-rc.1

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [495628bce0, f75a2cb4bb, 07c4ca0621, 4f72d62aa7]:</summary>
  - @rocket.chat/rest-typings@6.10.0-rc.0
  - @rocket.chat/api-client@0.2.0-rc.0

## 0.2.27

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.9.3
  - @rocket.chat/api-client@0.1.36

  </details>

## 0.2.26

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.9.2
  - @rocket.chat/api-client@0.1.35

  </details>

## 0.2.25

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.9.1
  - @rocket.chat/api-client@0.1.34

  </details>

## 0.2.24

### Patch Changes

- <details><summary>Updated dependencies [f83bd56cc5]:</summary>
  - @rocket.chat/rest-typings@6.9.0
  - @rocket.chat/api-client@0.1.33

  </details>

## 0.2.24-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.9.0-rc.2
  - @rocket.chat/api-client@0.1.33-rc.2

  </details>

## 0.2.24-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.9.0-rc.1
  - @rocket.chat/api-client@0.1.33-rc.1

  </details>

## 0.2.24-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f83bd56cc5]:</summary>
  - @rocket.chat/rest-typings@6.9.0-rc.0
  - @rocket.chat/api-client@0.1.33-rc.0

  </details>

## 0.2.23

### Patch Changes

- <details><summary>Updated dependencies [845fd64f45, 9a6a7d0a40, 845fd64f45, b94ca7c30b, 9902554388]:</summary>
  - @rocket.chat/rest-typings@6.8.0
  - @rocket.chat/api-client@0.1.32

  </details>

## 0.2.23-rc.2

### Patch Changes

- <details><summary>Updated dependencies [b94ca7c30b]:</summary>
  - @rocket.chat/rest-typings@6.8.0-rc.2
  - @rocket.chat/api-client@0.1.32-rc.2

  </details>

## 0.2.23-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/api-client@0.1.31-rc.1

  </details>

## 0.2.23-rc.0

### Patch Changes

- <details><summary>Updated dependencies [845fd64f45, 9a6a7d0a40, 845fd64f45, 9902554388]:</summary>
  - @rocket.chat/rest-typings@6.8.0-rc.0
  - @rocket.chat/api-client@0.1.30-rc.0

## 0.2.22

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/api-client@0.1.31

  </details>

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.7.1
  - @rocket.chat/api-client@0.1.30

  </details>

## 0.2.20

### Patch Changes

- ([#31941](https://github.com/RocketChat/Rocket.Chat/pull/31941)) fix: livechat sdk reconnect not resubscribing

- ([#31823](https://github.com/RocketChat/Rocket.Chat/pull/31823)) Revert unintentional changes real time presence data payload

- <details><summary>Updated dependencies [d1b1ffe9e5]:</summary>
  - @rocket.chat/rest-typings@6.7.0
  - @rocket.chat/api-client@0.1.29

  </details>

## 0.2.20-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.7.0-rc.4
  - @rocket.chat/api-client@0.1.29-rc.4

  </details>

## 0.2.20-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.7.0-rc.3
  - @rocket.chat/api-client@0.1.29-rc.3

  </details>

## 0.2.20-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.7.0-rc.2
  - @rocket.chat/api-client@0.1.29-rc.2

  </details>

## 0.2.20-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.7.0-rc.1
  - @rocket.chat/api-client@0.1.29-rc.1

  </details>

## 0.2.20-rc.0

### Patch Changes

- ([#31941](https://github.com/RocketChat/Rocket.Chat/pull/31941)) fix: livechat sdk reconnect not resubscribing

- ([#31823](https://github.com/RocketChat/Rocket.Chat/pull/31823)) Revert unintentional changes real time presence data payload

- <details><summary>Updated dependencies [d1b1ffe9e5]:</summary>
  - @rocket.chat/rest-typings@6.7.0-rc.0
  - @rocket.chat/api-client@0.1.29-rc.0

  </details>

## 0.2.19

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.6
  - @rocket.chat/api-client@0.1.28

  </details>

## 0.2.18

### Patch Changes

- ([#31941](https://github.com/RocketChat/Rocket.Chat/pull/31941)) fix: livechat sdk reconnect not resubscribing

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.5
  - @rocket.chat/api-client@0.1.27

  </details>

## 0.2.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.4
  - @rocket.chat/api-client@0.1.26

  </details>

## 0.2.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.3
  - @rocket.chat/api-client@0.1.25

  </details>

## 0.2.15

### Patch Changes

- ([#31823](https://github.com/RocketChat/Rocket.Chat/pull/31823)) Revert unintentional changes real time presence data payload

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.2
  - @rocket.chat/api-client@0.1.24

  </details>

## 0.2.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.1
  - @rocket.chat/api-client@0.1.23

  </details>

## 0.2.13

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- ([#31304](https://github.com/RocketChat/Rocket.Chat/pull/31304)) chore: Add readme to ddp-client package

- <details><summary>Updated dependencies [b223cbde14, dbb08ef948, 748e57984d, 7c6198f49f, fdd9852079, 2260c04ec6]:</summary>
  - @rocket.chat/api-client@0.1.22
  - @rocket.chat/rest-typings@6.6.0

  </details>

## 0.2.13-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.0-rc.7
  - @rocket.chat/api-client@0.1.22-rc.7

  </details>

## 0.2.13-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.0-rc.6
  - @rocket.chat/api-client@0.1.22-rc.6

  </details>

## 0.2.13-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@6.6.0-rc.5
  - @rocket.chat/api-client@0.1.22-rc.5

  </details>

## 0.2.13-rc.4

### Patch Changes

- @rocket.chat/rest-typings@6.6.0-rc.4
- @rocket.chat/api-client@0.1.22-rc.4

## 0.2.13-rc.3

### Patch Changes

- @rocket.chat/rest-typings@6.6.0-rc.3
- @rocket.chat/api-client@0.1.22-rc.3

## 0.2.13-rc.2

### Patch Changes

- @rocket.chat/rest-typings@6.6.0-rc.2
- @rocket.chat/api-client@0.1.22-rc.2

## 0.2.13-rc.1

### Patch Changes

- @rocket.chat/rest-typings@6.6.0-rc.1
- @rocket.chat/api-client@0.1.22-rc.1

## 0.2.13-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- 97cd497e5e: chore: Add readme to ddp-client package
- Updated dependencies [b223cbde14]
- Updated dependencies [dbb08ef948]
- Updated dependencies [748e57984d]
- Updated dependencies [7c6198f49f]
- Updated dependencies [fdd9852079]
- Updated dependencies [2260c04ec6]
  - @rocket.chat/api-client@0.1.22-rc.0
  - @rocket.chat/rest-typings@6.6.0-rc.0

## 0.2.12

### Patch Changes

- @rocket.chat/rest-typings@6.5.3
- @rocket.chat/api-client@0.1.21

## 0.2.11

### Patch Changes

- @rocket.chat/rest-typings@6.5.2
- @rocket.chat/api-client@0.1.20

## 0.2.10

### Patch Changes

- c2b224fd82: Exceeding API calls when sending OTR messages
- c2b224fd82: SDK login methods not saving token
- c2b224fd82: removed @rocket.chat/license as a dependency of ddp client
- c2b224fd82: fixed an issue with the ddp client reconnection not resuming the login
- c2b224fd82: fixed an issue with the ddp client account not saving credentials correctly
- c2b224fd82: Fixed a problem where chained callbacks' return value was being overrided by some callbacks returning something different, causing callbacks with lower priority to operate on invalid values
- Updated dependencies [c2b224fd82]
  - @rocket.chat/rest-typings@6.5.1
  - @rocket.chat/api-client@0.1.19

## 0.2.9

### Patch Changes

- 5b9d6883bf: feat: Improve UI when MAC limits are reached
  feat: Limit endpoints on MAC limit reached
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [a98f3ff303]
- Updated dependencies [5f81a0f3cb]
  - @rocket.chat/rest-typings@6.5.0
  - @rocket.chat/api-client@0.1.18

## 0.2.9-rc.12

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.19
- @rocket.chat/api-client@0.1.18-rc.12

## 0.2.9-rc.11

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.18
- @rocket.chat/api-client@0.1.18-rc.11

## 0.2.9-rc.10

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.17
- @rocket.chat/api-client@0.1.18-rc.10

## 0.2.9-rc.9

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.16
- @rocket.chat/api-client@0.1.18-rc.9

## 0.2.9-rc.8

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.15
- @rocket.chat/api-client@0.1.18-rc.8

## 0.2.9-rc.7

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.14
- @rocket.chat/api-client@0.1.18-rc.7

## 0.2.9-rc.6

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.13
- @rocket.chat/api-client@0.1.18-rc.6

## 0.2.9-rc.5

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.12
- @rocket.chat/api-client@0.1.18-rc.5

## 0.2.9-rc.4

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.11
- @rocket.chat/api-client@0.1.18-rc.4

## 0.2.9-rc.3

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.10
- @rocket.chat/api-client@0.1.18-rc.3

## 0.2.9-rc.2

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.9
- @rocket.chat/api-client@0.1.18-rc.2

## 0.2.9-rc.1

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.8
- @rocket.chat/api-client@0.1.18-rc.1

## 0.2.6-rc.7

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.7
- @rocket.chat/api-client@0.1.15-rc.7

## 0.2.6-rc.6

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.6
- @rocket.chat/api-client@0.1.15-rc.6

## 0.2.6-rc.5

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.5
- @rocket.chat/api-client@0.1.15-rc.5

## 0.2.6-rc.4

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.4
- @rocket.chat/api-client@0.1.15-rc.4

## 0.2.6-rc.3

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.3
- @rocket.chat/api-client@0.1.15-rc.3

## 0.2.6-rc.2

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.2
- @rocket.chat/api-client@0.1.15-rc.2

## 0.2.6-rc.1

### Patch Changes

- @rocket.chat/rest-typings@6.5.0-rc.1
- @rocket.chat/api-client@0.1.15-rc.1

## 0.2.6-rc.0

### Patch Changes

- 5b9d6883bf: feat: Improve UI when MAC limits are reached
  feat: Limit endpoints on MAC limit reached
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [a98f3ff303]
- Updated dependencies [5f81a0f3cb]
  - @rocket.chat/rest-typings@6.5.0-rc.0
  - @rocket.chat/api-client@0.1.15-rc.0

## 0.2.8

### Patch Changes

- @rocket.chat/rest-typings@6.4.8
- @rocket.chat/api-client@0.1.17

## 0.2.7

### Patch Changes

- @rocket.chat/rest-typings@6.4.7
- @rocket.chat/api-client@0.1.16

## 0.2.6

### Patch Changes

- @rocket.chat/rest-typings@6.4.6
- @rocket.chat/api-client@0.1.15

## 0.2.5

### Patch Changes

- @rocket.chat/rest-typings@6.4.5
- @rocket.chat/api-client@0.1.14

## 0.2.4

### Patch Changes

- @rocket.chat/rest-typings@6.4.4
- @rocket.chat/api-client@0.1.13

## 0.2.3

### Patch Changes

- @rocket.chat/rest-typings@6.4.3
- @rocket.chat/api-client@0.1.12

## 0.2.2

### Patch Changes

- @rocket.chat/rest-typings@6.4.2
- @rocket.chat/api-client@0.1.11

## 0.2.1

### Patch Changes

- @rocket.chat/rest-typings@6.4.1
- @rocket.chat/api-client@0.1.10

## 0.2.0

### Minor Changes

- 982ef6f459: Add new event to notify users directly about new banners

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [2db32f0d4a]
- Updated dependencies [19aec23cda]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [357a3a50fa]
- Updated dependencies [1041d4d361]
- Updated dependencies [9496f1eb97]
- Updated dependencies [93d4912e17]
  - @rocket.chat/rest-typings@6.4.0
  - @rocket.chat/api-client@0.1.9

## 0.2.0-rc.5

### Patch Changes

- Updated dependencies [1041d4d361]
  - @rocket.chat/rest-typings@6.4.0-rc.5
  - @rocket.chat/api-client@0.1.9-rc.5

## 0.2.0-rc.4

### Patch Changes

- @rocket.chat/rest-typings@6.4.0-rc.4
- @rocket.chat/api-client@0.1.8-rc.4

## 0.2.0-rc.3

### Patch Changes

- @rocket.chat/rest-typings@6.4.0-rc.3
- @rocket.chat/api-client@0.1.8-rc.3

## 0.2.0-rc.2

### Patch Changes

- @rocket.chat/rest-typings@6.4.0-rc.2
- @rocket.chat/api-client@0.1.8-rc.2

## 0.2.0-rc.1

### Patch Changes

- @rocket.chat/rest-typings@6.4.0-rc.1
- @rocket.chat/api-client@0.1.8-rc.1

## 0.2.0-rc.0

### Minor Changes

- 982ef6f459: Add new event to notify users directly about new banners

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [2db32f0d4a]
- Updated dependencies [19aec23cda]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [357a3a50fa]
- Updated dependencies [9496f1eb97]
- Updated dependencies [93d4912e17]
  - @rocket.chat/rest-typings@6.4.0-rc.0
  - @rocket.chat/api-client@0.1.5-rc.0

## 0.1.8

### Patch Changes

- @rocket.chat/rest-typings@6.3.8
- @rocket.chat/api-client@0.1.8

## 0.1.7

### Patch Changes

- @rocket.chat/rest-typings@6.3.7
- @rocket.chat/api-client@0.1.7

## 0.1.6

### Patch Changes

- @rocket.chat/rest-typings@6.3.6
- @rocket.chat/api-client@0.1.6

## 0.1.5

### Patch Changes

- @rocket.chat/rest-typings@6.3.5
- @rocket.chat/api-client@0.1.5

## 0.1.4

### Patch Changes

- @rocket.chat/rest-typings@6.3.4
- @rocket.chat/api-client@0.1.4

## 0.1.3

### Patch Changes

- @rocket.chat/rest-typings@6.3.3
- @rocket.chat/api-client@0.1.3

## 0.1.2

### Patch Changes

- @rocket.chat/rest-typings@6.3.2
- @rocket.chat/api-client@0.1.2

## 0.1.1

### Patch Changes

- @rocket.chat/rest-typings@6.3.1
- @rocket.chat/api-client@0.1.1

## 0.1.0

### Minor Changes

- f379336951: Add new event to notify users directly about new banners

### Patch Changes

- e006013e5f: chore: New Livechat SDK Implementation
- Updated dependencies [e14ec50816]
- Updated dependencies [74aa677088]
- Updated dependencies [e006013e5f]
- Updated dependencies [e846d873b7]
- Updated dependencies [eecd9fc99a]
- Updated dependencies [6a474ff952]
- Updated dependencies [9da856cc67]
- Updated dependencies [f76d514341]
- Updated dependencies [40cebcc0f1]
- Updated dependencies [12d97e16c2]
- Updated dependencies [40cebcc0f1]
- Updated dependencies [0645f42e12]
- Updated dependencies [48ac55f4ea]
  - @rocket.chat/rest-typings@6.3.0
  - @rocket.chat/api-client@0.1.0

## 0.1.0-rc.10

### Minor Changes

- f379336951: Add new event to notify users directly about new banners

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.10
- @rocket.chat/api-client@0.1.0-rc.10

## 0.0.2-rc.9

### Patch Changes

- Updated dependencies [48ac55f4ea]
  - @rocket.chat/rest-typings@6.3.0-rc.9
  - @rocket.chat/api-client@0.1.0-rc.9

## 0.0.2-rc.8

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.8
- @rocket.chat/api-client@0.1.0-rc.8

## 0.0.2-rc.7

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.7
- @rocket.chat/api-client@0.1.0-rc.7

## 0.0.2-rc.6

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.6
- @rocket.chat/api-client@0.1.0-rc.6

## 0.0.2-rc.5

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.5
- @rocket.chat/api-client@0.1.0-rc.5

## 0.0.2-rc.4

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.4
- @rocket.chat/api-client@0.1.0-rc.4

## 0.0.2-rc.3

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.3
- @rocket.chat/api-client@0.1.0-rc.3

## 0.0.2-rc.2

### Patch Changes

- Updated dependencies [f76d514341]
  - @rocket.chat/rest-typings@6.3.0-rc.2
  - @rocket.chat/api-client@0.1.0-rc.2

## 0.0.2-rc.1

### Patch Changes

- @rocket.chat/rest-typings@6.3.0-rc.1
- @rocket.chat/api-client@0.1.0-rc.1

## 0.0.2-rc.0

### Patch Changes

- e006013e5f: chore: New Livechat SDK Implementation
- Updated dependencies [e14ec50816]
- Updated dependencies [74aa677088]
- Updated dependencies [e006013e5f]
- Updated dependencies [e846d873b7]
- Updated dependencies [eecd9fc99a]
- Updated dependencies [6a474ff952]
- Updated dependencies [9da856cc67]
- Updated dependencies [40cebcc0f1]
- Updated dependencies [12d97e16c2]
- Updated dependencies [40cebcc0f1]
- Updated dependencies [0645f42e12]
  - @rocket.chat/rest-typings@6.3.0-rc.0
  - @rocket.chat/api-client@0.1.0-rc.0
