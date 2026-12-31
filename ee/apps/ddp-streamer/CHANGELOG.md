# @rocket.chat/ddp-streamer

## 0.4.6-rc.0

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- ([#44317](https://github.com/RocketChat/Rocket.Chat/pull/44317)) Fixes microservices crashing when an event cannot be sent, for example when it exceeds the NATS payload limit. The service logs the failure and keeps running.

  Device logout and E2E key reset now revoke the login tokens before disconnecting the live sessions, so a failed disconnect no longer leaves the session valid.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 40cac0206778fe60a356714d17a154d64ec5b94e, 6c5a39f8653ab7103b67b890b119199697a84cb7, 5ce096236dc797e68367d426f381c7ed44a64d5d, 2827cd1eaffbb599345eb6c86221e23426aa9feb, 252b9da97dfcb86847cfc89979082fa1859cd4aa, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 58815c925c28e14d63c570151e12472053ac8339, 82f01ad1a303a877af8a0cb932479231edc42485, 65872262bb2e868a9bdfe522d01e6774b4cca308, 10f0d269e6706274a21650d21cddbaad822c44b6, 54acc30540137cabee6079ae7b19e856e44f796e, 245ac5d154089859e2b1e890b10e2a07a3e007ff, 0d2f4e862843560b353490231c33fe800e1cd711, 6716385ad1b8d9590a1cc40f9e60323cb4f3bfbb, d24d8e4a58ae65cc7362ffdb83596657a9aa352b, 94ecba685551918b25379bd883f0aeaaf7f61c06, fbac094870e9b11e2806a7354b0496870a04260a, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, ba1d9c409e0cdbcf538b7cc58ccf973ea3b0bbf9, 21c641fc23169830ff923a19268b1d896208a46d, 4d7af265bca4f32696003fce30f361e85ddc84c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/rest-typings@9.2.0-rc.0
  - @rocket.chat/models@3.2.0-rc.0
  - @rocket.chat/ddp-server@0.0.4-rc.0
  - @rocket.chat/model-typings@3.2.0-rc.0
  - @rocket.chat/network-broker@0.2.43-rc.0
  - @rocket.chat/core-services@1.2.0-rc.0
  - @rocket.chat/streamer@0.2.0-rc.0
  - @rocket.chat/instance-status@0.1.64-rc.0

  </details>

## 0.4.5

### Patch Changes

- <details><summary>Updated dependencies [c9283c8d95a2fc5bd0730a94c313d77b93053346]:</summary>
  - @rocket.chat/ddp-server@0.0.3
  - @rocket.chat/core-typings@9.1.1
  - @rocket.chat/rest-typings@9.1.1

  </details>

## 0.4.4

### Patch Changes

- ([#43315](https://github.com/RocketChat/Rocket.Chat/pull/43315)) Fixes users staying online until the DDP streamer restarted when their connection closed while they were still logging in

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, e6ba4ca30f3b4352101f0aa35960c1d106363a55, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/model-typings@3.1.0
  - @rocket.chat/models@3.1.0
  - @rocket.chat/core-services@1.1.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/rest-typings@9.1.0
  - @rocket.chat/network-broker@0.2.42
  - @rocket.chat/ddp-server@0.0.2
  - @rocket.chat/instance-status@0.1.63
  - @rocket.chat/streamer@0.1.3

  </details>

## 0.4.4-rc.0

### Patch Changes

- ([#43315](https://github.com/RocketChat/Rocket.Chat/pull/43315)) Fixes users staying online until the DDP streamer restarted when their connection closed while they were still logging in

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/model-typings@3.1.0-rc.0
  - @rocket.chat/models@3.1.0-rc.0
  - @rocket.chat/core-services@1.1.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/rest-typings@9.1.0-rc.0
  - @rocket.chat/instance-status@0.1.63-rc.0
  - @rocket.chat/streamer@0.1.3-rc.0
  - @rocket.chat/ddp-server@0.0.2-rc.0
  - @rocket.chat/network-broker@0.2.42-rc.0

  </details>

## 0.4.3

### Patch Changes

- ([#42174](https://github.com/RocketChat/Rocket.Chat/pull/42174) by [@sudoKrishna](https://github.com/sudoKrishna)) Fixes a memory leak in the DDP streamer where every subscription that failed to start stayed registered on its connection until the connection closed

- ([#42032](https://github.com/RocketChat/Rocket.Chat/pull/42032) by [@vasiliy-grinko](https://github.com/vasiliy-grinko)) Fixes a memory leak in the DDP streamer where every subscription a connection stopped kept a listener until the connection closed, which on long-lived connections with frequent subscription changes led to `MaxListenersExceededWarning` and eventually an out-of-memory crash

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes local users' typing indicators never being sent to federated rooms in microservices deployments.

- ([#42336](https://github.com/RocketChat/Rocket.Chat/pull/42336)) Fixes the DDP Streamer service not accepting websocket connections when it could not load the client versions at startup, which left every realtime feature unavailable while the service still looked healthy.

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes real-time updates emitted by the main Rocket.Chat process never reaching clients in microservices deployments, such as canned response changes, import progress, integration history clearing and typing indicators from apps, and stops the DDP Streamer service from delivering typing and other client-sent events twice to clients on the same instance and back to their sender.

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 687d88ff58975ac7d21ec059a0d151dcb75d8bd6, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6254de43f3e9e23078efed927e40b320c1586a66, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, 575d467b826f8057995e4cabad4c8369cfd45409, 575d467b826f8057995e4cabad4c8369cfd45409, 203d5ff96b613a12f85d9e59c57b4d177a4858c0, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 3dcddc61941c7896bc750220220cc7d5b72b9b46, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 4c152661022d34bfbe9bf78811eac286a31c47a5, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, 1df95ff2d31f1e077084596f0024c3e2c53ca1df, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, bff76c34b21caddbc316d69b62fac858a73d7164, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, a39b03fe5c248079365162e31994e1dece63e7c2, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/rest-typings@9.0.0
  - @rocket.chat/core-services@1.0.0
  - @rocket.chat/model-typings@3.0.0
  - @rocket.chat/models@3.0.0
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/streamer@0.1.2
  - @rocket.chat/network-broker@0.2.41
  - @rocket.chat/instance-status@0.1.62
  - @rocket.chat/logger@1.0.2

  </details>

## 0.4.3-rc.0

### Patch Changes

- ([#42174](https://github.com/RocketChat/Rocket.Chat/pull/42174) by [@sudoKrishna](https://github.com/sudoKrishna)) Fixes a memory leak in the DDP streamer where every subscription that failed to start stayed registered on its connection until the connection closed

- ([#42032](https://github.com/RocketChat/Rocket.Chat/pull/42032) by [@vasiliy-grinko](https://github.com/vasiliy-grinko)) Fixes a memory leak in the DDP streamer where every subscription a connection stopped kept a listener until the connection closed, which on long-lived connections with frequent subscription changes led to `MaxListenersExceededWarning` and eventually an out-of-memory crash

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes local users' typing indicators never being sent to federated rooms in microservices deployments.

- ([#42336](https://github.com/RocketChat/Rocket.Chat/pull/42336)) Fixes the DDP Streamer service not accepting websocket connections when it could not load the client versions at startup, which left every realtime feature unavailable while the service still looked healthy.

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes real-time updates emitted by the main Rocket.Chat process never reaching clients in microservices deployments, such as canned response changes, import progress, integration history clearing and typing indicators from apps, and stops the DDP Streamer service from delivering typing and other client-sent events twice to clients on the same instance and back to their sender.

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, 575d467b826f8057995e4cabad4c8369cfd45409, 575d467b826f8057995e4cabad4c8369cfd45409, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, 1df95ff2d31f1e077084596f0024c3e2c53ca1df, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, a39b03fe5c248079365162e31994e1dece63e7c2, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/rest-typings@9.0.0-rc.0
  - @rocket.chat/core-services@1.0.0-rc.0
  - @rocket.chat/model-typings@3.0.0-rc.0
  - @rocket.chat/models@3.0.0-rc.0
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/network-broker@0.2.41-rc.0
  - @rocket.chat/streamer@0.1.2-rc.0
  - @rocket.chat/instance-status@0.1.62-rc.0
  - @rocket.chat/logger@1.0.2-rc.0

  </details>

## 0.4.2

### Patch Changes

- ([#42301](https://github.com/RocketChat/Rocket.Chat/pull/42301)) Fixes login service configuration changes being lost by the DDP Streamer service when no client was subscribed at the moment of the change, which left newly connected clients with an outdated list of login services until the next change or a restart.

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 1c48beb3300fe2dcbae5094aca4f27ab2ce985e4, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/model-typings@2.6.0
  - @rocket.chat/models@2.6.0
  - @rocket.chat/core-services@0.17.0
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/rest-typings@8.9.0
  - @rocket.chat/network-broker@0.2.40
  - @rocket.chat/instance-status@0.1.61
  - @rocket.chat/streamer@0.1.1

  </details>

## 0.4.2-rc.0

### Patch Changes

- ([#42301](https://github.com/RocketChat/Rocket.Chat/pull/42301)) Fixes login service configuration changes being lost by the DDP Streamer service when no client was subscribed at the moment of the change, which left newly connected clients with an outdated list of login services until the next change or a restart.

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 1c48beb3300fe2dcbae5094aca4f27ab2ce985e4, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/model-typings@2.6.0-rc.0
  - @rocket.chat/models@2.6.0-rc.0
  - @rocket.chat/core-services@0.17.0-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/rest-typings@8.9.0-rc.0
  - @rocket.chat/streamer@0.1.1-rc.0
  - @rocket.chat/instance-status@0.1.61-rc.0
  - @rocket.chat/network-broker@0.2.40-rc.0

  </details>

## 0.4.1

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- ([#41763](https://github.com/RocketChat/Rocket.Chat/pull/41763)) Drops `@rocket.chat/string-helpers` in favor of `@rocket.chat/tools`

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0
  - @rocket.chat/model-typings@2.5.0
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/models@2.5.0
  - @rocket.chat/core-services@0.16.0
  - @rocket.chat/network-broker@0.2.39
  - @rocket.chat/instance-status@0.1.60

  </details>

## 0.4.1-rc.0

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- ([#41763](https://github.com/RocketChat/Rocket.Chat/pull/41763)) Drops `@rocket.chat/string-helpers` in favor of `@rocket.chat/tools`

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0-rc.0
  - @rocket.chat/model-typings@2.5.0-rc.0
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/models@2.5.0-rc.0
  - @rocket.chat/core-services@0.16.0-rc.0
  - @rocket.chat/emitter@0.33.0
  - @rocket.chat/instance-status@0.1.60-rc.0
  - @rocket.chat/network-broker@0.2.39-rc.0

  </details>

## 0.4.0

### Minor Changes

- ([#39324](https://github.com/RocketChat/Rocket.Chat/pull/39324)) Adds support for running Rocket.Chat in FIPS mode. The monolith and all microservices (ddp-streamer, account-service, authorization-service, presence-service, queue-worker, omnichannel-transcript) can now enforce FIPS-compliant cryptography via Node.js/OpenSSL FIPS, with dedicated FIPS Docker images. Running in FIPS mode requires a license including the new `fips` module, and FIPS status is now reported in server logs and statistics.

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1, 6041285601ce6f9586f85cff72fb167642893245]:</summary>
  - @rocket.chat/model-typings@2.4.0
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/models@2.4.0
  - @rocket.chat/rest-typings@8.7.0
  - @rocket.chat/core-services@0.15.0
  - @rocket.chat/network-broker@0.2.38
  - @rocket.chat/instance-status@0.1.59

  </details>

## 0.4.0-rc.0

### Minor Changes

- ([#39324](https://github.com/RocketChat/Rocket.Chat/pull/39324)) Adds support for running Rocket.Chat in FIPS mode. The monolith and all microservices (ddp-streamer, account-service, authorization-service, presence-service, queue-worker, omnichannel-transcript) can now enforce FIPS-compliant cryptography via Node.js/OpenSSL FIPS, with dedicated FIPS Docker images. Running in FIPS mode requires a license including the new `fips` module, and FIPS status is now reported in server logs and statistics.

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1, 6041285601ce6f9586f85cff72fb167642893245]:</summary>
  - @rocket.chat/model-typings@2.4.0-rc.0
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/models@2.4.0-rc.0
  - @rocket.chat/rest-typings@8.7.0-rc.0
  - @rocket.chat/core-services@0.15.0-rc.0
  - @rocket.chat/instance-status@0.1.59-rc.0
  - @rocket.chat/network-broker@0.2.38-rc.0

  </details>

## 0.3.58

### Patch Changes

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, a7279cebc73edfa4b991eb593730c08e8f5e9001, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/model-typings@2.3.1
  - @rocket.chat/models@2.3.1
  - @rocket.chat/core-services@0.14.2
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/rest-typings@8.6.0
  - @rocket.chat/network-broker@0.2.37
  - @rocket.chat/instance-status@0.1.58

  </details>

## 0.3.58-rc.0

### Patch Changes

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, a7279cebc73edfa4b991eb593730c08e8f5e9001, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/model-typings@2.3.1-rc.0
  - @rocket.chat/models@2.3.1-rc.0
  - @rocket.chat/core-services@0.14.2-rc.0
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/rest-typings@8.6.0-rc.0
  - @rocket.chat/instance-status@0.1.58-rc.0
  - @rocket.chat/network-broker@0.2.37-rc.0

  </details>

## 0.3.57

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/model-typings@2.3.0
  - @rocket.chat/models@2.3.0
  - @rocket.chat/rest-typings@8.5.0
  - @rocket.chat/core-typings@8.5.0
  - @rocket.chat/network-broker@0.2.36
  - @rocket.chat/core-services@0.14.1
  - @rocket.chat/instance-status@0.1.57

  </details>

## 0.3.57-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, ae9f740d6af20557eac61b4af902c868b4132b49, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/model-typings@2.3.0-rc.0
  - @rocket.chat/models@2.3.0-rc.0
  - @rocket.chat/rest-typings@8.5.0-rc.0
  - @rocket.chat/core-typings@8.5.0-rc.0
  - @rocket.chat/core-services@0.14.1-rc.0
  - @rocket.chat/instance-status@0.1.57-rc.0
  - @rocket.chat/network-broker@0.2.36-rc.0

  </details>

## 0.3.56

### Patch Changes

- ([#40057](https://github.com/RocketChat/Rocket.Chat/pull/40057)) Fixes an issue where some DDP method calls could incorrectly return a 404 error.

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/core-services@0.14.0
  - @rocket.chat/model-typings@2.2.0
  - @rocket.chat/models@2.2.0
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/rest-typings@8.4.0
  - @rocket.chat/network-broker@0.2.35
  - @rocket.chat/instance-status@0.1.56

  </details>

## 0.3.56-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/rest-typings@8.4.0-rc.2
  - @rocket.chat/core-services@0.14.0-rc.2
  - @rocket.chat/model-typings@2.2.0-rc.2
  - @rocket.chat/models@2.2.0-rc.2
  - @rocket.chat/network-broker@0.2.35-rc.2
  - @rocket.chat/instance-status@0.1.56-rc.2

  </details>

## 0.3.56-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.14.0-rc.1
  - @rocket.chat/network-broker@0.2.35-rc.1
  - @rocket.chat/core-typings@8.4.0-rc.1
  - @rocket.chat/rest-typings@8.4.0-rc.1
  - @rocket.chat/model-typings@2.2.0-rc.1
  - @rocket.chat/models@2.2.0-rc.1
  - @rocket.chat/instance-status@0.1.56-rc.1

  </details>

## 0.3.55

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.13.4
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/rest-typings@8.3.2
  - @rocket.chat/model-typings@2.1.4
  - @rocket.chat/models@2.1.4
  - @rocket.chat/network-broker@0.2.34
  - @rocket.chat/instance-status@0.1.55

  </details>

## 0.3.54

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/rest-typings@8.3.1
  - @rocket.chat/core-services@0.13.3
  - @rocket.chat/model-typings@2.1.3
  - @rocket.chat/models@2.1.3
  - @rocket.chat/network-broker@0.2.33
  - @rocket.chat/instance-status@0.1.54

  </details>

## 0.3.56-rc.0

### Patch Changes

- ([#40057](https://github.com/RocketChat/Rocket.Chat/pull/40057)) Fixes an issue where some DDP method calls could incorrectly return a 404 error.

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/core-services@0.14.0-rc.0
  - @rocket.chat/model-typings@2.2.0-rc.0
  - @rocket.chat/models@2.2.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/rest-typings@8.4.0-rc.0
  - @rocket.chat/network-broker@0.2.33-rc.0
  - @rocket.chat/instance-status@0.1.54-rc.0

  </details>

## 0.3.53

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, cd2fc208d351032c0b729755af4886665dca08b6, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/model-typings@2.1.2
  - @rocket.chat/models@2.1.2
  - @rocket.chat/rest-typings@8.3.0
  - @rocket.chat/network-broker@0.2.32
  - @rocket.chat/instance-status@0.1.53
  - @rocket.chat/core-services@0.13.2
  - @rocket.chat/core-typings@8.3.0
  - @rocket.chat/tracing@0.0.2
  - @rocket.chat/logger@1.0.1

  </details>

## 0.3.53-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/rest-typings@8.3.0-rc.4
  - @rocket.chat/core-services@0.13.2-rc.4
  - @rocket.chat/model-typings@2.1.2-rc.4
  - @rocket.chat/models@2.1.2-rc.4
  - @rocket.chat/network-broker@0.2.32-rc.4
  - @rocket.chat/instance-status@0.1.53-rc.4

  </details>

## 0.3.53-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/rest-typings@8.3.0-rc.3
  - @rocket.chat/core-services@0.13.2-rc.3
  - @rocket.chat/model-typings@2.1.2-rc.3
  - @rocket.chat/models@2.1.2-rc.3
  - @rocket.chat/network-broker@0.2.32-rc.3
  - @rocket.chat/instance-status@0.1.53-rc.3

  </details>

## 0.3.53-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/rest-typings@8.3.0-rc.2
  - @rocket.chat/core-services@0.13.2-rc.2
  - @rocket.chat/model-typings@2.1.2-rc.2
  - @rocket.chat/models@2.1.2-rc.2
  - @rocket.chat/network-broker@0.2.32-rc.2
  - @rocket.chat/instance-status@0.1.53-rc.2

  </details>

## 0.3.53-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/rest-typings@8.3.0-rc.1
  - @rocket.chat/core-services@0.13.2-rc.1
  - @rocket.chat/model-typings@2.1.2-rc.1
  - @rocket.chat/models@2.1.2-rc.1
  - @rocket.chat/network-broker@0.2.32-rc.1
  - @rocket.chat/instance-status@0.1.53-rc.1

  </details>

## 0.3.53-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, cd2fc208d351032c0b729755af4886665dca08b6, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/model-typings@2.1.2-rc.0
  - @rocket.chat/models@2.1.2-rc.0
  - @rocket.chat/rest-typings@8.3.0-rc.0
  - @rocket.chat/network-broker@0.2.32-rc.0
  - @rocket.chat/instance-status@0.1.53-rc.0
  - @rocket.chat/core-services@0.13.2-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0
  - @rocket.chat/tracing@0.0.2-rc.0
  - @rocket.chat/logger@1.0.1-rc.0

  </details>

## 0.3.52

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/rest-typings@8.2.1
  - @rocket.chat/core-services@0.13.1
  - @rocket.chat/model-typings@2.1.1
  - @rocket.chat/models@2.1.1
  - @rocket.chat/network-broker@0.2.31
  - @rocket.chat/instance-status@0.1.52

  </details>

## 0.3.51

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 11e1c51f0867a35c69ce9b6eeca25dbbe2c71872, 88da141f3c2af6f91980c7ca8b8777161f99a068, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 87faec13b3c0efc3e85627f9b70c4561b7231416, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/model-typings@2.1.0
  - @rocket.chat/core-typings@8.2.0
  - @rocket.chat/models@2.1.0
  - @rocket.chat/core-services@0.13.0
  - @rocket.chat/rest-typings@8.2.0
  - @rocket.chat/instance-status@0.1.51
  - @rocket.chat/network-broker@0.2.30

  </details>

## 0.3.51-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/rest-typings@8.2.0-rc.2
  - @rocket.chat/core-services@0.13.0-rc.2
  - @rocket.chat/model-typings@2.1.0-rc.2
  - @rocket.chat/models@2.1.0-rc.2
  - @rocket.chat/network-broker@0.2.30-rc.2
  - @rocket.chat/instance-status@0.1.51-rc.2

  </details>

## 0.3.51-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/rest-typings@8.2.0-rc.1
  - @rocket.chat/core-services@0.13.0-rc.1
  - @rocket.chat/model-typings@2.1.0-rc.1
  - @rocket.chat/models@2.1.0-rc.1
  - @rocket.chat/network-broker@0.2.30-rc.1
  - @rocket.chat/instance-status@0.1.51-rc.1

  </details>

## 0.3.51-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 11e1c51f0867a35c69ce9b6eeca25dbbe2c71872, 88da141f3c2af6f91980c7ca8b8777161f99a068, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 87faec13b3c0efc3e85627f9b70c4561b7231416, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/model-typings@2.1.0-rc.0
  - @rocket.chat/core-typings@8.2.0-rc.0
  - @rocket.chat/models@2.1.0-rc.0
  - @rocket.chat/core-services@0.13.0-rc.0
  - @rocket.chat/rest-typings@8.2.0-rc.0
  - @rocket.chat/instance-status@0.1.51-rc.0
  - @rocket.chat/network-broker@0.2.30-rc.0

  </details>

## 0.3.50

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/rest-typings@8.1.1
  - @rocket.chat/core-services@0.12.3
  - @rocket.chat/model-typings@2.0.3
  - @rocket.chat/models@2.0.3
  - @rocket.chat/network-broker@0.2.29
  - @rocket.chat/instance-status@0.1.50

  </details>

## 0.3.49

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 7b51ba84340480fa28e85c8f35d9d2f947d3250e, fd319d58a621d66c20029fd962ddb24a1a24ecc3, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/model-typings@2.0.2
  - @rocket.chat/models@2.0.2
  - @rocket.chat/core-services@0.12.2
  - @rocket.chat/rest-typings@8.1.0
  - @rocket.chat/core-typings@8.1.0
  - @rocket.chat/instance-status@0.1.49
  - @rocket.chat/network-broker@0.2.28

  </details>

## 0.3.49-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.12.2-rc.2
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/rest-typings@8.1.0-rc.2
  - @rocket.chat/network-broker@0.2.28-rc.2
  - @rocket.chat/model-typings@2.0.2-rc.2
  - @rocket.chat/models@2.0.2-rc.2
  - @rocket.chat/instance-status@0.1.49-rc.2

  </details>

## 0.3.49-rc.1

### Patch Changes

- <details><summary>Updated dependencies [fd319d58a621d66c20029fd962ddb24a1a24ecc3]:</summary>
  - @rocket.chat/rest-typings@8.1.0-rc.1
  - @rocket.chat/core-services@0.12.1-rc.1
  - @rocket.chat/models@2.0.1-rc.1
  - @rocket.chat/network-broker@0.2.27-rc.1
  - @rocket.chat/instance-status@0.1.48-rc.1
  - @rocket.chat/core-typings@8.1.0-rc.1
  - @rocket.chat/model-typings@2.0.1-rc.1

  </details>

## 0.3.49-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 7b51ba84340480fa28e85c8f35d9d2f947d3250e, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/model-typings@2.0.1-rc.0
  - @rocket.chat/models@2.0.1-rc.0
  - @rocket.chat/core-services@0.12.1-rc.0
  - @rocket.chat/rest-typings@8.1.0-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.0
  - @rocket.chat/instance-status@0.1.48-rc.0
  - @rocket.chat/network-broker@0.2.27-rc.0

  </details>

## 0.3.48

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.1
  - @rocket.chat/rest-typings@8.0.1
  - @rocket.chat/core-services@0.12.1
  - @rocket.chat/model-typings@2.0.1
  - @rocket.chat/models@2.0.1
  - @rocket.chat/network-broker@0.2.27
  - @rocket.chat/instance-status@0.1.48

  </details>

## 0.3.47

### Patch Changes

- ([#37551](https://github.com/RocketChat/Rocket.Chat/pull/37551)) Ensures presence stays accurate by refreshing connections on heartbeats and removing stale sessions.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 1baa03cced8f94584da1224ad59cad86f219707a, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, 4aa3634186d97f4144c39f6b42a65107d3d30df0, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/model-typings@2.0.0
  - @rocket.chat/models@2.0.0
  - @rocket.chat/core-services@0.12.0
  - @rocket.chat/logger@1.0.0
  - @rocket.chat/instance-status@0.1.47
  - @rocket.chat/network-broker@0.2.26

  </details>

## 0.3.47-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/rest-typings@8.0.0-rc.5
  - @rocket.chat/core-services@0.12.0-rc.5
  - @rocket.chat/model-typings@2.0.0-rc.5
  - @rocket.chat/models@2.0.0-rc.5
  - @rocket.chat/network-broker@0.2.26-rc.5
  - @rocket.chat/instance-status@0.1.47-rc.5

  </details>

## 0.3.47-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/rest-typings@8.0.0-rc.4
  - @rocket.chat/core-services@0.12.0-rc.4
  - @rocket.chat/model-typings@2.0.0-rc.4
  - @rocket.chat/models@2.0.0-rc.4
  - @rocket.chat/network-broker@0.2.26-rc.4
  - @rocket.chat/instance-status@0.1.47-rc.4

  </details>

## 0.3.47-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.12.0-rc.3
  - @rocket.chat/network-broker@0.2.26-rc.3
  - @rocket.chat/core-typings@8.0.0-rc.3
  - @rocket.chat/rest-typings@8.0.0-rc.3
  - @rocket.chat/model-typings@2.0.0-rc.3
  - @rocket.chat/models@2.0.0-rc.3
  - @rocket.chat/instance-status@0.1.47-rc.3

  </details>

## 0.3.47-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/rest-typings@8.0.0-rc.2
  - @rocket.chat/core-services@0.12.0-rc.2
  - @rocket.chat/model-typings@2.0.0-rc.2
  - @rocket.chat/models@2.0.0-rc.2
  - @rocket.chat/network-broker@0.2.26-rc.2
  - @rocket.chat/instance-status@0.1.47-rc.2

  </details>

## 0.3.47-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/rest-typings@8.0.0-rc.1
  - @rocket.chat/core-services@0.12.0-rc.1
  - @rocket.chat/model-typings@2.0.0-rc.1
  - @rocket.chat/models@2.0.0-rc.1
  - @rocket.chat/network-broker@0.2.26-rc.1
  - @rocket.chat/instance-status@0.1.47-rc.1

  </details>

## 0.3.47-rc.0

### Patch Changes

- ([#37551](https://github.com/RocketChat/Rocket.Chat/pull/37551)) Ensures presence stays accurate by refreshing connections on heartbeats and removing stale sessions.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 1baa03cced8f94584da1224ad59cad86f219707a, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, 4aa3634186d97f4144c39f6b42a65107d3d30df0, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.0
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/model-typings@2.0.0-rc.0
  - @rocket.chat/models@2.0.0-rc.0
  - @rocket.chat/core-services@0.12.0-rc.0
  - @rocket.chat/logger@1.0.0-rc.0
  - @rocket.chat/instance-status@0.1.47-rc.0
  - @rocket.chat/network-broker@0.2.26-rc.0

  </details>

## 0.3.46

### Patch Changes

- ([#37883](https://github.com/RocketChat/Rocket.Chat/pull/37883) by [@dionisio-bot](https://github.com/dionisio-bot)) Ensures presence stays accurate by refreshing connections on heartbeats and removing stale sessions.

- <details><summary>Updated dependencies [eef2b390a8e4664ad4b974e7ea579982245efce5]:</summary>
  - @rocket.chat/core-services@0.11.2
  - @rocket.chat/network-broker@0.2.25
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/rest-typings@7.13.2
  - @rocket.chat/model-typings@1.9.2
  - @rocket.chat/models@1.8.2
  - @rocket.chat/instance-status@0.1.46

  </details>

## 0.3.45

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/rest-typings@7.13.1
  - @rocket.chat/core-services@0.11.1
  - @rocket.chat/model-typings@1.9.1
  - @rocket.chat/models@1.8.1
  - @rocket.chat/network-broker@0.2.24
  - @rocket.chat/instance-status@0.1.45

  </details>

## 0.3.44

### Patch Changes

- <details><summary>Updated dependencies [8596daf01ac84864caa63dd937971e557933d401, 83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/core-services@0.11.0
  - @rocket.chat/models@1.8.0
  - @rocket.chat/core-typings@7.13.0
  - @rocket.chat/model-typings@1.9.0
  - @rocket.chat/rest-typings@7.13.0
  - @rocket.chat/network-broker@0.2.23
  - @rocket.chat/instance-status@0.1.44

  </details>

## 0.3.44-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/rest-typings@7.13.0-rc.2
  - @rocket.chat/core-services@0.11.0-rc.2
  - @rocket.chat/model-typings@1.9.0-rc.2
  - @rocket.chat/models@1.8.0-rc.2
  - @rocket.chat/network-broker@0.2.23-rc.2
  - @rocket.chat/instance-status@0.1.44-rc.2

  </details>

## 0.3.44-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/rest-typings@7.13.0-rc.1
  - @rocket.chat/core-services@0.11.0-rc.1
  - @rocket.chat/model-typings@1.9.0-rc.1
  - @rocket.chat/models@1.8.0-rc.1
  - @rocket.chat/network-broker@0.2.21-rc.1
  - @rocket.chat/instance-status@0.1.42-rc.1
  </details>

## 0.3.44-rc.0

### Patch Changes

- <details><summary>Updated dependencies [8596daf01ac84864caa63dd937971e557933d401, 83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/core-services@0.11.0-rc.0
  - @rocket.chat/models@1.8.0-rc.0
  - @rocket.chat/core-typings@7.13.0-rc.0
  - @rocket.chat/model-typings@1.9.0-rc.0
  - @rocket.chat/rest-typings@7.13.0-rc.0
  - @rocket.chat/network-broker@0.2.21-rc.0
  - @rocket.chat/instance-status@0.1.42-rc.0

  </details>

## 0.3.43

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/rest-typings@7.12.2
  - @rocket.chat/core-services@0.10.6
  - @rocket.chat/model-typings@1.8.3
  - @rocket.chat/models@1.7.3
  - @rocket.chat/network-broker@0.2.22
  - @rocket.chat/instance-status@0.1.43
  </details>

## 0.3.42

### Patch Changes

- <details><summary>Updated dependencies [8cbd9bfd0566cbd7d86d8b40ea7d58d6ef382742]:</summary>
  - @rocket.chat/models@1.7.2
  - @rocket.chat/core-services@0.10.5
  - @rocket.chat/instance-status@0.1.42
  - @rocket.chat/core-typings@7.12.1
  - @rocket.chat/rest-typings@7.12.1
  - @rocket.chat/network-broker@0.2.21
  - @rocket.chat/model-typings@1.8.2

  </details>

## 0.3.41

### Patch Changes

- ([#37218](https://github.com/RocketChat/Rocket.Chat/pull/37218)) Adds deprecation warning on `livechat:setupConnection`

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0
  - @rocket.chat/core-typings@7.12.0
  - @rocket.chat/core-services@0.10.4
  - @rocket.chat/models@1.7.1
  - @rocket.chat/model-typings@1.8.1
  - @rocket.chat/network-broker@0.2.20
  - @rocket.chat/instance-status@0.1.41

  </details>

## 0.3.41-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/rest-typings@7.12.0-rc.4
  - @rocket.chat/core-services@0.10.4-rc.4
  - @rocket.chat/model-typings@1.8.1-rc.4
  - @rocket.chat/models@1.7.1-rc.4
  - @rocket.chat/network-broker@0.2.20-rc.4
  - @rocket.chat/instance-status@0.1.41-rc.4

  </details>

## 0.3.41-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/rest-typings@7.12.0-rc.3
  - @rocket.chat/core-services@0.10.4-rc.3
  - @rocket.chat/model-typings@1.8.1-rc.3
  - @rocket.chat/models@1.7.1-rc.3
  - @rocket.chat/network-broker@0.2.20-rc.3
  - @rocket.chat/instance-status@0.1.41-rc.3

  </details>

## 0.3.41-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/rest-typings@7.12.0-rc.2
  - @rocket.chat/core-services@0.10.4-rc.2
  - @rocket.chat/model-typings@1.8.1-rc.2
  - @rocket.chat/models@1.7.1-rc.2
  - @rocket.chat/network-broker@0.2.20-rc.2
  - @rocket.chat/instance-status@0.1.41-rc.2

  </details>

## 0.3.41-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/rest-typings@7.12.0-rc.1
  - @rocket.chat/core-services@0.10.4-rc.1
  - @rocket.chat/model-typings@1.8.1-rc.1
  - @rocket.chat/models@1.7.1-rc.1
  - @rocket.chat/network-broker@0.2.20-rc.1
  - @rocket.chat/instance-status@0.1.41-rc.1

  </details>

## 0.3.41-rc.0

### Patch Changes

- ([#37218](https://github.com/RocketChat/Rocket.Chat/pull/37218)) Adds deprecation warning on `livechat:setupConnection`

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.0
  - @rocket.chat/core-typings@7.12.0-rc.0
  - @rocket.chat/core-services@0.10.4-rc.0
  - @rocket.chat/models@1.7.1-rc.0
  - @rocket.chat/model-typings@1.8.1-rc.0
  - @rocket.chat/network-broker@0.2.20-rc.0
  - @rocket.chat/instance-status@0.1.41-rc.0

  </details>

## 0.3.40

### Patch Changes

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 3dfb557f723a395bc1e00f2647675968c46656bc, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/models@1.7.0
  - @rocket.chat/rest-typings@7.11.0
  - @rocket.chat/model-typings@1.8.0
  - @rocket.chat/core-services@0.10.3
  - @rocket.chat/core-typings@7.11.0
  - @rocket.chat/instance-status@0.1.40
  - @rocket.chat/network-broker@0.2.19

  </details>

## 0.3.40-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/rest-typings@7.11.0-rc.7
  - @rocket.chat/core-services@0.10.3-rc.7
  - @rocket.chat/model-typings@1.8.0-rc.7
  - @rocket.chat/models@1.7.0-rc.7
  - @rocket.chat/network-broker@0.2.19-rc.7
  - @rocket.chat/instance-status@0.1.40-rc.7

  </details>

## 0.3.40-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/rest-typings@7.11.0-rc.6
  - @rocket.chat/core-services@0.10.2-rc.6
  - @rocket.chat/model-typings@1.8.0-rc.6
  - @rocket.chat/models@1.7.0-rc.6
  - @rocket.chat/network-broker@0.2.18-rc.6
  - @rocket.chat/instance-status@0.1.39-rc.6

  </details>

## 0.3.39-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/rest-typings@7.11.0-rc.5
  - @rocket.chat/core-services@0.10.2-rc.5
  - @rocket.chat/model-typings@1.8.0-rc.5
  - @rocket.chat/models@1.7.0-rc.5
  - @rocket.chat/network-broker@0.2.18-rc.5
  - @rocket.chat/instance-status@0.1.39-rc.5

  </details>

## 0.3.39-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/rest-typings@7.11.0-rc.4
  - @rocket.chat/core-services@0.10.2-rc.4
  - @rocket.chat/model-typings@1.8.0-rc.4
  - @rocket.chat/models@1.7.0-rc.4
  - @rocket.chat/network-broker@0.2.18-rc.4
  - @rocket.chat/instance-status@0.1.39-rc.4

  </details>

## 0.3.39-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/rest-typings@7.11.0-rc.3
  - @rocket.chat/core-services@0.10.2-rc.3
  - @rocket.chat/model-typings@1.8.0-rc.3
  - @rocket.chat/models@1.7.0-rc.3
  - @rocket.chat/network-broker@0.2.18-rc.3
  - @rocket.chat/instance-status@0.1.39-rc.3

  </details>

## 0.3.39-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/rest-typings@7.11.0-rc.2
  - @rocket.chat/core-services@0.10.1-rc.2
  - @rocket.chat/model-typings@1.8.0-rc.2
  - @rocket.chat/models@1.7.0-rc.2
  - @rocket.chat/network-broker@0.2.17-rc.2
  - @rocket.chat/instance-status@0.1.38-rc.2
  </details>

## 0.3.39-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/rest-typings@7.11.0-rc.1
  - @rocket.chat/core-services@0.10.1-rc.1
  - @rocket.chat/model-typings@1.8.0-rc.1
  - @rocket.chat/models@1.7.0-rc.1
  - @rocket.chat/network-broker@0.2.17-rc.1
  - @rocket.chat/instance-status@0.1.38-rc.1

  </details>

## 0.3.39-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 3dfb557f723a395bc1e00f2647675968c46656bc, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/models@1.7.0-rc.0
  - @rocket.chat/rest-typings@7.11.0-rc.0
  - @rocket.chat/model-typings@1.8.0-rc.0
  - @rocket.chat/core-services@0.10.1-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0
  - @rocket.chat/instance-status@0.1.38-rc.0
  - @rocket.chat/network-broker@0.2.17-rc.0

  </details>

## 0.3.39

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.2
  - @rocket.chat/rest-typings@7.10.2
  - @rocket.chat/core-services@0.10.2
  - @rocket.chat/model-typings@1.7.2
  - @rocket.chat/models@1.6.2
  - @rocket.chat/network-broker@0.2.18
  - @rocket.chat/instance-status@0.1.39
  </details>

## 0.3.38

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/core-services@0.10.1
    - @rocket.chat/core-typings@7.10.1
    - @rocket.chat/rest-typings@7.10.1
    - @rocket.chat/model-typings@1.7.1
    - @rocket.chat/models@1.6.1
    - @rocket.chat/network-broker@0.2.17
    - @rocket.chat/instance-status@0.1.38
  </details>

## 0.3.37

### Patch Changes

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, b25f05acd07762387fa45d67a1241b982c192f5d, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, fd32867fd4949bc2951a22075498ccb551cc6bbc, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0
  - @rocket.chat/model-typings@1.7.0
  - @rocket.chat/models@1.6.0
  - @rocket.chat/core-typings@7.10.0
  - @rocket.chat/core-services@0.10.0
  - @rocket.chat/instance-status@0.1.37
  - @rocket.chat/network-broker@0.2.16

  </details>

## 0.3.37-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.6
  - @rocket.chat/rest-typings@7.10.0-rc.6
  - @rocket.chat/core-services@0.10.0-rc.6
  - @rocket.chat/model-typings@1.7.0-rc.6
  - @rocket.chat/models@1.6.0-rc.6
  - @rocket.chat/network-broker@0.2.16-rc.6
  - @rocket.chat/instance-status@0.1.37-rc.6

  </details>

## 0.3.37-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.5
  - @rocket.chat/rest-typings@7.10.0-rc.5
  - @rocket.chat/core-services@0.10.0-rc.5
  - @rocket.chat/model-typings@1.7.0-rc.5
  - @rocket.chat/models@1.6.0-rc.5
  - @rocket.chat/network-broker@0.2.13-rc.5
  - @rocket.chat/instance-status@0.1.34-rc.5
  </details>

## 0.3.34-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.4
  - @rocket.chat/rest-typings@7.10.0-rc.4
  - @rocket.chat/core-services@0.10.0-rc.4
  - @rocket.chat/model-typings@1.7.0-rc.4
  - @rocket.chat/models@1.6.0-rc.4
  - @rocket.chat/network-broker@0.2.13-rc.4
  - @rocket.chat/instance-status@0.1.34-rc.4
  </details>

## 0.3.34-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.10.0-rc.3
  - @rocket.chat/core-typings@7.10.0-rc.3
  - @rocket.chat/rest-typings@7.10.0-rc.3
  - @rocket.chat/model-typings@1.7.0-rc.3
  - @rocket.chat/models@1.6.0-rc.3
  - @rocket.chat/network-broker@0.2.13-rc.3
  - @rocket.chat/instance-status@0.1.34-rc.3
  </details>

## 0.3.34-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.2
  - @rocket.chat/rest-typings@7.10.0-rc.2
  - @rocket.chat/core-services@0.10.0-rc.2
  - @rocket.chat/model-typings@1.7.0-rc.2
  - @rocket.chat/models@1.6.0-rc.2
  - @rocket.chat/network-broker@0.2.13-rc.2
  - @rocket.chat/instance-status@0.1.34-rc.2

  </details>

## 0.3.34-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.1
  - @rocket.chat/rest-typings@7.10.0-rc.1
  - @rocket.chat/core-services@0.10.0-rc.1
  - @rocket.chat/model-typings@1.7.0-rc.1
  - @rocket.chat/models@1.6.0-rc.1
  - @rocket.chat/network-broker@0.2.13-rc.1
  - @rocket.chat/instance-status@0.1.34-rc.1

  </details>

## 0.3.34-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, b25f05acd07762387fa45d67a1241b982c192f5d, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, fd32867fd4949bc2951a22075498ccb551cc6bbc, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.0
  - @rocket.chat/model-typings@1.7.0-rc.0
  - @rocket.chat/models@1.6.0-rc.0
  - @rocket.chat/core-typings@7.10.0-rc.0
  - @rocket.chat/core-services@0.10.0-rc.0
  - @rocket.chat/instance-status@0.1.34-rc.0
  - @rocket.chat/network-broker@0.2.13-rc.0
    </details>

## 0.3.36

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.3
  - @rocket.chat/rest-typings@7.9.3
  - @rocket.chat/core-services@0.9.15
  - @rocket.chat/model-typings@1.6.15
  - @rocket.chat/models@1.5.15
  - @rocket.chat/network-broker@0.2.15
  - @rocket.chat/instance-status@0.1.36
  </details>

## 0.3.35

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.2
  - @rocket.chat/rest-typings@7.9.2
  - @rocket.chat/core-services@0.9.14
  - @rocket.chat/model-typings@1.6.14
  - @rocket.chat/models@1.5.14
  - @rocket.chat/network-broker@0.2.14
  - @rocket.chat/instance-status@0.1.35
  </details>

## 0.3.34

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.1
  - @rocket.chat/rest-typings@7.9.1
  - @rocket.chat/core-services@0.9.13
  - @rocket.chat/model-typings@1.6.13
  - @rocket.chat/models@1.5.13
  - @rocket.chat/network-broker@0.2.13
  - @rocket.chat/instance-status@0.1.34
  </details>

## 0.3.33

### Patch Changes

- ([#36105](https://github.com/RocketChat/Rocket.Chat/pull/36105)) Fixes an issue that was causing ddp-streamer process to break if the communication with presence service was interrupted for any reason.

- <details><summary>Updated dependencies [6f4429f1ac0e8a6aaed3b1fb378711388cafc325, 459f635a5160fcb0f73fb96b267f76145c11b3e4, 0de9318f344b49cb4afbce6bf8b26f943346343d, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, e5eda7eb5c3e45ff0798559922c732f5b537d023]:</summary>
  - @rocket.chat/core-services@0.9.12
  - @rocket.chat/model-typings@1.6.12
  - @rocket.chat/models@1.5.12
  - @rocket.chat/rest-typings@7.9.0
  - @rocket.chat/core-typings@7.9.0
  - @rocket.chat/network-broker@0.2.12
  - @rocket.chat/instance-status@0.1.33

  </details>

## 0.3.33-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.9.11-rc.2
  - @rocket.chat/core-typings@7.9.0-rc.2
  - @rocket.chat/rest-typings@7.9.0-rc.2
  - @rocket.chat/model-typings@1.6.11-rc.2
  - @rocket.chat/models@1.5.11-rc.2
  - @rocket.chat/network-broker@0.2.11-rc.2
  - @rocket.chat/instance-status@0.1.32-rc.2
  </details>

## 0.3.33-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.1
  - @rocket.chat/rest-typings@7.9.0-rc.1
  - @rocket.chat/core-services@0.9.11-rc.1
  - @rocket.chat/model-typings@1.6.11-rc.1
  - @rocket.chat/models@1.5.11-rc.1
  - @rocket.chat/network-broker@0.2.11-rc.1
  - @rocket.chat/instance-status@0.1.32-rc.1

  </details>

## 0.3.33-rc.0

### Patch Changes

- ([#36105](https://github.com/RocketChat/Rocket.Chat/pull/36105)) Fixes an issue that was causing ddp-streamer process to break if the communication with presence service was interrupted for any reason.

- <details><summary>Updated dependencies [6f4429f1ac0e8a6aaed3b1fb378711388cafc325, 459f635a5160fcb0f73fb96b267f76145c11b3e4, 0de9318f344b49cb4afbce6bf8b26f943346343d, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, e5eda7eb5c3e45ff0798559922c732f5b537d023]:</summary>
  - @rocket.chat/core-services@0.9.11-rc.0
  - @rocket.chat/model-typings@1.6.11-rc.0
  - @rocket.chat/models@1.5.11-rc.0
  - @rocket.chat/rest-typings@7.9.0-rc.0
  - @rocket.chat/core-typings@7.9.0-rc.0
  - @rocket.chat/network-broker@0.2.11-rc.0
  - @rocket.chat/instance-status@0.1.32-rc.0

## 0.3.32

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.9.11
  - @rocket.chat/core-typings@7.8.3
  - @rocket.chat/rest-typings@7.8.3
  - @rocket.chat/model-typings@1.6.11
  - @rocket.chat/models@1.5.11
  - @rocket.chat/network-broker@0.2.11
  - @rocket.chat/instance-status@0.1.32
  </details>

## 0.3.31

### Patch Changes

- <details><summary>Updated dependencies [617caa8e7be9c650b96cc1fcc5b836eaa3e7ae39]:</summary>
  - @rocket.chat/model-typings@1.6.10
  - @rocket.chat/models@1.5.10
  - @rocket.chat/core-services@0.9.10
  - @rocket.chat/instance-status@0.1.31
  - @rocket.chat/network-broker@0.2.10
  - @rocket.chat/core-typings@7.8.2
  - @rocket.chat/rest-typings@7.8.2

  </details>

## 0.3.30

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.1
  - @rocket.chat/rest-typings@7.8.1
  - @rocket.chat/core-services@0.9.9
  - @rocket.chat/model-typings@1.6.9
  - @rocket.chat/models@1.5.9
  - @rocket.chat/network-broker@0.2.9
  - @rocket.chat/instance-status@0.1.30

  </details>

## 0.3.29

### Patch Changes

- ([#36105](https://github.com/RocketChat/Rocket.Chat/pull/36105)) Fixes an issue that was causing ddp-streamer process to break if the communication with presence service was interrupted for any reason.

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858, dc26071ba3e0242d1ea7cf819f05c76ab307b229, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c, d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0
  - @rocket.chat/model-typings@1.6.8
  - @rocket.chat/models@1.5.8
  - @rocket.chat/core-typings@7.8.0
  - @rocket.chat/core-services@0.9.8
  - @rocket.chat/instance-status@0.1.29
  - @rocket.chat/network-broker@0.2.8

  </details>

## 0.3.29-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.9
  - @rocket.chat/rest-typings@7.8.0-rc.9
  - @rocket.chat/core-services@0.9.8-rc.9
  - @rocket.chat/model-typings@1.6.8-rc.9
  - @rocket.chat/models@1.5.8-rc.9
  - @rocket.chat/network-broker@0.2.8-rc.9
  - @rocket.chat/instance-status@0.1.29-rc.9

  </details>

## 0.3.26-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.9.5-rc.8
  - @rocket.chat/core-typings@7.8.0-rc.8
  - @rocket.chat/rest-typings@7.8.0-rc.8
  - @rocket.chat/model-typings@1.6.5-rc.8
  - @rocket.chat/models@1.5.5-rc.8
  - @rocket.chat/network-broker@0.2.5-rc.8
  - @rocket.chat/instance-status@0.1.26-rc.8

  </details>

## 0.3.26-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.7
  - @rocket.chat/rest-typings@7.8.0-rc.7
  - @rocket.chat/core-services@0.9.5-rc.7
  - @rocket.chat/model-typings@1.6.5-rc.7
  - @rocket.chat/models@1.5.5-rc.7
  - @rocket.chat/network-broker@0.2.5-rc.7
  - @rocket.chat/instance-status@0.1.26-rc.7

  </details>

## 0.3.26-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.6
  - @rocket.chat/rest-typings@7.8.0-rc.6
  - @rocket.chat/core-services@0.9.5-rc.6
  - @rocket.chat/model-typings@1.6.5-rc.6
  - @rocket.chat/models@1.5.5-rc.6
  - @rocket.chat/network-broker@0.2.5-rc.6
  - @rocket.chat/instance-status@0.1.26-rc.6

  </details>

## 0.3.26-rc.5

### Patch Changes

- ([#36105](https://github.com/RocketChat/Rocket.Chat/pull/36105)) Fixes an issue that was causing ddp-streamer process to break if the communication with presence service was interrupted for any reason.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.5
  - @rocket.chat/rest-typings@7.8.0-rc.5
  - @rocket.chat/core-services@0.9.5-rc.5
  - @rocket.chat/model-typings@1.6.5-rc.5
  - @rocket.chat/models@1.5.5-rc.5
  - @rocket.chat/network-broker@0.2.5-rc.5
  - @rocket.chat/instance-status@0.1.26-rc.5

  </details>

## 0.3.26-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.4
  - @rocket.chat/rest-typings@7.8.0-rc.4
  - @rocket.chat/core-services@0.9.5-rc.4
  - @rocket.chat/model-typings@1.6.5-rc.4
  - @rocket.chat/models@1.5.5-rc.4
  - @rocket.chat/network-broker@0.2.5-rc.4
  - @rocket.chat/instance-status@0.1.26-rc.4

  </details>

## 0.3.26-rc.3

### Patch Changes

- <details><summary>Updated dependencies [d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.3
  - @rocket.chat/core-services@0.9.5-rc.3
  - @rocket.chat/models@1.5.5-rc.3
  - @rocket.chat/network-broker@0.2.5-rc.3
  - @rocket.chat/instance-status@0.1.26-rc.3
  - @rocket.chat/core-typings@7.8.0-rc.3
  - @rocket.chat/model-typings@1.6.5-rc.3

  </details>

## 0.3.26-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.2
  - @rocket.chat/rest-typings@7.8.0-rc.2
  - @rocket.chat/core-services@0.9.5-rc.2
  - @rocket.chat/model-typings@1.6.5-rc.2
  - @rocket.chat/models@1.5.5-rc.2
  - @rocket.chat/network-broker@0.2.5-rc.2
  - @rocket.chat/instance-status@0.1.26-rc.2

  </details>

## 0.3.26-rc.1

## 0.3.29-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.1
  - @rocket.chat/rest-typings@7.8.0-rc.1
  - @rocket.chat/core-services@0.9.5-rc.1
  - @rocket.chat/model-typings@1.6.5-rc.1
  - @rocket.chat/models@1.5.5-rc.1
  - @rocket.chat/network-broker@0.2.5-rc.1
  - @rocket.chat/instance-status@0.1.26-rc.1
  </details>

## 0.3.26-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858, dc26071ba3e0242d1ea7cf819f05c76ab307b229, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.0
  - @rocket.chat/model-typings@1.6.5-rc.0
  - @rocket.chat/models@1.5.5-rc.0
  - @rocket.chat/core-typings@7.8.0-rc.0
  - @rocket.chat/core-services@0.9.5-rc.0
  - @rocket.chat/instance-status@0.1.26-rc.0
  - @rocket.chat/network-broker@0.2.5-rc.0

  </details>

## 0.3.28

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-services@0.9.7
  - @rocket.chat/core-typings@7.7.4
  - @rocket.chat/rest-typings@7.7.4
  - @rocket.chat/model-typings@1.6.7
  - @rocket.chat/models@1.5.7
  - @rocket.chat/network-broker@0.2.7
  - @rocket.chat/instance-status@0.1.28
  </details>

## 0.3.27

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.3
  - @rocket.chat/rest-typings@7.7.3
  - @rocket.chat/core-services@0.9.6
  - @rocket.chat/model-typings@1.6.6
  - @rocket.chat/models@1.5.6
  - @rocket.chat/network-broker@0.2.6
  - @rocket.chat/instance-status@0.1.27

  </details>

## 0.3.26

### Patch Changes

- ([#36323](https://github.com/RocketChat/Rocket.Chat/pull/36323) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes an issue that was causing ddp-streamer process to break if the communication with presence service was interrupted for any reason.

- <details><summary>Updated dependencies [8874a5aab72c962f213d128a54393d95f7dabef8]:</summary>
  - @rocket.chat/rest-typings@7.7.2
  - @rocket.chat/core-services@0.9.5
  - @rocket.chat/models@1.5.5
  - @rocket.chat/network-broker@0.2.5
  - @rocket.chat/instance-status@0.1.26
  - @rocket.chat/core-typings@7.7.2
  - @rocket.chat/model-typings@1.6.5

  </details>

## 0.3.25

### Patch Changes

- <details><summary>Updated dependencies [016611917a86c738c22f7da4235e3ad38cf81e2a, 710f6b2bc211ba1d06d701f99d17bf2405d19b32]:</summary>
  - @rocket.chat/rest-typings@7.7.1
  - @rocket.chat/model-typings@1.6.4
  - @rocket.chat/models@1.5.4
  - @rocket.chat/core-services@0.9.4
  - @rocket.chat/instance-status@0.1.25
  - @rocket.chat/network-broker@0.2.4
  - @rocket.chat/core-typings@7.7.1

  </details>

## 0.3.24

### Patch Changes

- <details><summary>Updated dependencies [0c3ac1f67922e25f8122f4e34c22f4d7278ad97a, 7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d36fc25a47281aad298edc6fc3a6e981d279f61, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/models@1.5.3
  - @rocket.chat/rest-typings@7.7.0
  - @rocket.chat/model-typings@1.6.3
  - @rocket.chat/core-services@0.9.3
  - @rocket.chat/instance-status@0.1.24
  - @rocket.chat/core-typings@7.7.0
  - @rocket.chat/network-broker@0.2.3

  </details>

## 0.3.24-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.6
  - @rocket.chat/rest-typings@7.7.0-rc.6
  - @rocket.chat/core-services@0.9.3-rc.6
  - @rocket.chat/model-typings@1.6.3-rc.6
  - @rocket.chat/models@1.5.3-rc.6
  - @rocket.chat/network-broker@0.2.3-rc.6
  - @rocket.chat/instance-status@0.1.24-rc.6

  </details>

## 0.3.24-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.5
  - @rocket.chat/rest-typings@7.7.0-rc.5
  - @rocket.chat/core-services@0.9.3-rc.5
  - @rocket.chat/model-typings@1.6.3-rc.5
  - @rocket.chat/models@1.5.3-rc.5
  - @rocket.chat/network-broker@0.2.3-rc.5
  - @rocket.chat/instance-status@0.1.24-rc.5

  </details>

## 0.3.24-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1-rc.4
  - @rocket.chat/rest-typings@7.7.1-rc.4
  - @rocket.chat/core-services@0.9.3-rc.4
  - @rocket.chat/model-typings@1.6.3-rc.4
  - @rocket.chat/models@1.5.3-rc.4
  - @rocket.chat/network-broker@0.2.3-rc.4
  - @rocket.chat/instance-status@0.1.24-rc.4

  </details>

## 0.3.24-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.3
  - @rocket.chat/rest-typings@7.7.0-rc.3
  - @rocket.chat/core-services@0.9.1-rc.3
  - @rocket.chat/model-typings@1.6.1-rc.3
  - @rocket.chat/models@1.5.1-rc.3
  - @rocket.chat/network-broker@0.2.1-rc.3
  - @rocket.chat/instance-status@0.1.22-rc.3

  </details>

## 0.3.24-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@7.7.0-rc.2
  - @rocket.chat/rest-typings@7.7.0-rc.2
  - @rocket.chat/core-services@0.9.1-rc.2
  - @rocket.chat/model-typings@1.6.1-rc.2
  - @rocket.chat/models@1.5.1-rc.2
  - @rocket.chat/network-broker@0.2.1-rc.2
  - @rocket.chat/instance-status@0.1.22-rc.2
  </details>

## 0.3.24-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.1
  - @rocket.chat/rest-typings@7.7.0-rc.1
  - @rocket.chat/core-services@0.9.1-rc.1
  - @rocket.chat/model-typings@1.6.1-rc.1
  - @rocket.chat/models@1.5.1-rc.1
  - @rocket.chat/network-broker@0.2.1-rc.1
  - @rocket.chat/instance-status@0.1.22-rc.1

  </details>

## 0.3.24-rc.0

### Patch Changes

- <details><summary>Updated dependencies [0c3ac1f67922e25f8122f4e34c22f4d7278ad97a, 7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d36fc25a47281aad298edc6fc3a6e981d279f61, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/models@1.5.1-rc.0
  - @rocket.chat/rest-typings@7.7.0-rc.0
  - @rocket.chat/model-typings@1.6.1-rc.0
  - @rocket.chat/core-services@0.9.1-rc.0
  - @rocket.chat/instance-status@0.1.22-rc.0
  - @rocket.chat/core-typings@7.7.0-rc.0
  - @rocket.chat/network-broker@0.2.1-rc.0

  </details>

## 0.3.23

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.2
  - @rocket.chat/rest-typings@7.6.2
  - @rocket.chat/core-services@0.9.2
  - @rocket.chat/model-typings@1.6.2
  - @rocket.chat/models@1.5.2
  - @rocket.chat/network-broker@0.2.2
  - @rocket.chat/instance-status@0.1.23
  </details>

## 0.3.22

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-services@0.9.1
  - @rocket.chat/core-typings@7.6.1
  - @rocket.chat/rest-typings@7.6.1
  - @rocket.chat/model-typings@1.6.1
  - @rocket.chat/models@1.5.1
  - @rocket.chat/network-broker@0.2.1
  - @rocket.chat/instance-status@0.1.22
  </details>

## 0.3.21

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, 3f1cddac558a1edc68c94d635698e1245c7172e2, 45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, a8896a7ed96021f1c0d0b1eb44945ee3f69a080b, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, e868a6f6598b7eb2843ef79126d18abd1f604b4f, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0
  - @rocket.chat/models@1.5.0
  - @rocket.chat/model-typings@1.6.0
  - @rocket.chat/network-broker@0.2.0
  - @rocket.chat/core-services@0.9.0
  - @rocket.chat/rest-typings@7.6.0
  - @rocket.chat/instance-status@0.1.21

  </details>

## 0.3.21-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.8
  - @rocket.chat/rest-typings@7.6.0-rc.8
  - @rocket.chat/core-services@0.9.0-rc.8
  - @rocket.chat/model-typings@1.6.0-rc.8
  - @rocket.chat/models@1.5.0-rc.8
  - @rocket.chat/network-broker@0.2.0-rc.8
  - @rocket.chat/instance-status@0.1.21-rc.8

  </details>

## 0.3.21-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.7
  - @rocket.chat/rest-typings@7.6.0-rc.7
  - @rocket.chat/core-services@0.9.0-rc.7
  - @rocket.chat/model-typings@1.6.0-rc.7
  - @rocket.chat/models@1.5.0-rc.7
  - @rocket.chat/network-broker@0.2.0-rc.7
  - @rocket.chat/instance-status@0.1.21-rc.7

  </details>

## 0.3.21-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.6
  - @rocket.chat/rest-typings@7.6.0-rc.6
  - @rocket.chat/core-services@0.9.0-rc.6
  - @rocket.chat/model-typings@1.6.0-rc.6
  - @rocket.chat/models@1.5.0-rc.6
  - @rocket.chat/network-broker@0.2.0-rc.6
  - @rocket.chat/instance-status@0.1.21-rc.6

  </details>

## 0.3.21-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.5
  - @rocket.chat/rest-typings@7.6.0-rc.5
  - @rocket.chat/core-services@0.9.0-rc.5
  - @rocket.chat/model-typings@1.6.0-rc.5
  - @rocket.chat/models@1.5.0-rc.5
  - @rocket.chat/network-broker@0.2.0-rc.5
  - @rocket.chat/instance-status@0.1.21-rc.5

  </details>

## 0.3.21-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.4
  - @rocket.chat/rest-typings@7.6.0-rc.4
  - @rocket.chat/core-services@0.9.0-rc.4
  - @rocket.chat/model-typings@1.6.0-rc.4
  - @rocket.chat/models@1.5.0-rc.4
  - @rocket.chat/network-broker@0.2.0-rc.4
  - @rocket.chat/instance-status@0.1.21-rc.4

  </details>

## 0.3.21-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.3
  - @rocket.chat/rest-typings@7.6.0-rc.3
  - @rocket.chat/core-services@0.9.0-rc.3
  - @rocket.chat/model-typings@1.6.0-rc.3
  - @rocket.chat/models@1.5.0-rc.3
  - @rocket.chat/network-broker@0.2.0-rc.3
  - @rocket.chat/instance-status@0.1.21-rc.3

  </details>

## 0.3.21-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.2
  - @rocket.chat/rest-typings@7.6.0-rc.2
  - @rocket.chat/core-services@0.9.0-rc.2
  - @rocket.chat/model-typings@1.6.0-rc.2
  - @rocket.chat/models@1.5.0-rc.2
  - @rocket.chat/network-broker@0.2.0-rc.2
  - @rocket.chat/instance-status@0.1.21-rc.2

  </details>

## 0.3.21-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.1
  - @rocket.chat/rest-typings@7.6.0-rc.1
  - @rocket.chat/core-services@0.9.0-rc.1
  - @rocket.chat/model-typings@1.6.0-rc.1
  - @rocket.chat/models@1.5.0-rc.1
  - @rocket.chat/network-broker@0.2.0-rc.1
  - @rocket.chat/instance-status@0.1.20-rc.1

  </details>

## 0.3.21-rc.0

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, 3f1cddac558a1edc68c94d635698e1245c7172e2, 45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, a8896a7ed96021f1c0d0b1eb44945ee3f69a080b, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, e868a6f6598b7eb2843ef79126d18abd1f604b4f, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.0
  - @rocket.chat/models@1.5.0-rc.0
  - @rocket.chat/model-typings@1.6.0-rc.0
  - @rocket.chat/network-broker@0.2.0-rc.0
  - @rocket.chat/core-services@0.9.0-rc.0
  - @rocket.chat/rest-typings@7.6.0-rc.0
  - @rocket.chat/instance-status@0.1.20-rc.0

  </details>

## 0.3.20

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.1
  - @rocket.chat/rest-typings@7.5.1
  - @rocket.chat/core-services@0.8.1
  - @rocket.chat/model-typings@1.5.1
  - @rocket.chat/models@1.4.1
  - @rocket.chat/network-broker@0.1.12
  - @rocket.chat/instance-status@0.1.20

  </details>

## 0.3.19

### Patch Changes

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 3b5406172c5575f09e9f5a2cb3ff99122900afde, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, cc4111cf0b1458dd97369baf8969734f337650dc, 4129dbc934f240a9972aa92ab159ee34e518587a, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0
  - @rocket.chat/model-typings@1.5.0
  - @rocket.chat/models@1.4.0
  - @rocket.chat/core-typings@7.5.0
  - @rocket.chat/core-services@0.8.0
  - @rocket.chat/instance-status@0.1.19
  - @rocket.chat/network-broker@0.1.11

  </details>

## 0.3.19-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.5
  - @rocket.chat/rest-typings@7.5.0-rc.5
  - @rocket.chat/core-services@0.8.0-rc.5
  - @rocket.chat/model-typings@1.5.0-rc.5
  - @rocket.chat/models@1.4.0-rc.5
  - @rocket.chat/network-broker@0.1.11-rc.5
  - @rocket.chat/instance-status@0.1.19-rc.5

  </details>

## 0.3.19-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.8.0-rc.4
  - @rocket.chat/core-typings@7.5.0-rc.4
  - @rocket.chat/rest-typings@7.5.0-rc.4
  - @rocket.chat/model-typings@1.5.0-rc.4
  - @rocket.chat/models@1.4.0-rc.4
  - @rocket.chat/network-broker@0.1.11-rc.4
  - @rocket.chat/instance-status@0.1.19-rc.4

  </details>

## 0.3.19-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.3
  - @rocket.chat/rest-typings@7.5.0-rc.3
  - @rocket.chat/core-services@0.8.0-rc.3
  - @rocket.chat/model-typings@1.5.0-rc.3
  - @rocket.chat/models@1.4.0-rc.3
  - @rocket.chat/network-broker@0.1.11-rc.3
  - @rocket.chat/instance-status@0.1.19-rc.3

  </details>

## 0.3.19-rc.2

### Patch Changes

- <details><summary>Updated dependencies [cc4111cf0b1458dd97369baf8969734f337650dc]:</summary>
  - @rocket.chat/core-services@0.8.0-rc.2
  - @rocket.chat/rest-typings@7.5.0-rc.2
  - @rocket.chat/models@1.4.0-rc.2
  - @rocket.chat/network-broker@0.1.11-rc.2
  - @rocket.chat/instance-status@0.1.19-rc.2
  - @rocket.chat/core-typings@7.5.0-rc.2
  - @rocket.chat/model-typings@1.5.0-rc.2

  </details>

## 0.3.19-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.1
  - @rocket.chat/rest-typings@7.5.0-rc.1
  - @rocket.chat/core-services@0.7.11-rc.1
  - @rocket.chat/model-typings@1.5.0-rc.1
  - @rocket.chat/models@1.4.0-rc.1
  - @rocket.chat/network-broker@0.1.11-rc.1
  - @rocket.chat/instance-status@0.1.19-rc.1

  </details>

## 0.3.19-rc.0

### Patch Changes

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 3b5406172c5575f09e9f5a2cb3ff99122900afde, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, 4129dbc934f240a9972aa92ab159ee34e518587a, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.0
  - @rocket.chat/model-typings@1.5.0-rc.0
  - @rocket.chat/models@1.4.0-rc.0
  - @rocket.chat/core-typings@7.5.0-rc.0
  - @rocket.chat/core-services@0.7.10-rc.0
  - @rocket.chat/instance-status@0.1.18-rc.0
  - @rocket.chat/network-broker@0.1.10-rc.0

  </details>

## 0.3.18

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.1
  - @rocket.chat/rest-typings@7.4.1
  - @rocket.chat/core-services@0.7.10
  - @rocket.chat/model-typings@1.4.1
  - @rocket.chat/models@1.3.1
  - @rocket.chat/network-broker@0.1.10
  - @rocket.chat/instance-status@0.1.18

  </details>

## 0.3.17

### Patch Changes

- ([#35120](https://github.com/RocketChat/Rocket.Chat/pull/35120)) Fixes behavior of app updates that would save undesired field changes to documents

- ([#35181](https://github.com/RocketChat/Rocket.Chat/pull/35181)) Bump meteor to 3.1.2 and Node version to 20.13.1

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, f80ac66b006080313f4aa5a04706ff9c8790622b, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0
  - @rocket.chat/models@1.3.0
  - @rocket.chat/model-typings@1.4.0
  - @rocket.chat/network-broker@0.1.9
  - @rocket.chat/core-typings@7.4.0
  - @rocket.chat/core-services@0.7.9
  - @rocket.chat/instance-status@0.1.17

  </details>

## 0.3.17-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.5
  - @rocket.chat/rest-typings@7.4.0-rc.5
  - @rocket.chat/core-services@0.7.9-rc.5
  - @rocket.chat/model-typings@1.4.0-rc.5
  - @rocket.chat/models@1.3.0-rc.5
  - @rocket.chat/network-broker@0.1.9-rc.5
  - @rocket.chat/instance-status@0.1.17-rc.5

  </details>

## 0.3.17-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.4
  - @rocket.chat/rest-typings@7.4.0-rc.4
  - @rocket.chat/core-services@0.7.9-rc.4
  - @rocket.chat/model-typings@1.4.0-rc.4
  - @rocket.chat/models@1.3.0-rc.4
  - @rocket.chat/network-broker@0.1.9-rc.4
  - @rocket.chat/instance-status@0.1.17-rc.4

  </details>

## 0.3.16-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.3
  - @rocket.chat/rest-typings@7.4.0-rc.3
  - @rocket.chat/core-services@0.7.8-rc.3
  - @rocket.chat/model-typings@1.4.0-rc.3
  - @rocket.chat/models@1.3.0-rc.3
  - @rocket.chat/network-broker@0.1.8-rc.3
  - @rocket.chat/instance-status@0.1.16-rc.3
  </details>

## 0.3.16-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.2
  - @rocket.chat/rest-typings@7.4.0-rc.2
  - @rocket.chat/core-services@0.7.8-rc.2
  - @rocket.chat/model-typings@1.4.0-rc.2
  - @rocket.chat/models@1.3.0-rc.2
  - @rocket.chat/network-broker@0.1.8-rc.2
  - @rocket.chat/instance-status@0.1.16-rc.2

  </details>

## 0.3.16-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.1
  - @rocket.chat/rest-typings@7.4.0-rc.1
  - @rocket.chat/core-services@0.7.8-rc.1
  - @rocket.chat/model-typings@1.4.0-rc.1
  - @rocket.chat/models@1.3.0-rc.1
  - @rocket.chat/network-broker@0.1.8-rc.1
  - @rocket.chat/instance-status@0.1.16-rc.1

  </details>

## 0.3.16-rc.0

### Patch Changes

- ([#35120](https://github.com/RocketChat/Rocket.Chat/pull/35120)) Fixes behavior of app updates that would save undesired field changes to documents

- ([#35181](https://github.com/RocketChat/Rocket.Chat/pull/35181)) Bump meteor to 3.1.2 and Node version to 20.13.1

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, f80ac66b006080313f4aa5a04706ff9c8790622b, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.0
  - @rocket.chat/models@1.3.0-rc.0
  - @rocket.chat/model-typings@1.4.0-rc.0
  - @rocket.chat/network-broker@0.1.6-rc.0
  - @rocket.chat/core-typings@7.4.0-rc.0
  - @rocket.chat/core-services@0.7.6-rc.0
  - @rocket.chat/instance-status@0.1.14-rc.0

  </details>

## 0.3.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.3
  - @rocket.chat/rest-typings@7.3.3
  - @rocket.chat/core-services@0.7.8
  - @rocket.chat/model-typings@1.3.3
  - @rocket.chat/models@1.2.3
  - @rocket.chat/network-broker@0.1.8
  - @rocket.chat/instance-status@0.1.16
  </details>

## 0.3.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.2
  - @rocket.chat/rest-typings@7.3.2
  - @rocket.chat/core-services@0.7.7
  - @rocket.chat/model-typings@1.3.2
  - @rocket.chat/models@1.2.2
  - @rocket.chat/network-broker@0.1.7
  - @rocket.chat/instance-status@0.1.15

  </details>

## 0.3.14

### Patch Changes

- <details><summary>Updated dependencies [b7905dfebe48d27d0d774fb23cc579ea9dfd01f4]:</summary>
  - @rocket.chat/model-typings@1.3.1
  - @rocket.chat/models@1.2.1
  - @rocket.chat/core-services@0.7.6
  - @rocket.chat/instance-status@0.1.14
  - @rocket.chat/network-broker@0.1.6
  - @rocket.chat/core-typings@7.3.1
  - @rocket.chat/rest-typings@7.3.1

  </details>

## 0.3.13

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [79cba772bd8ae0a1e084687b47e05f312e85078a, 5506c406f4a22145ece065ad2b797225e94423ca, c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, c0fa1c884cccab47f4e68dd81457c424cf176f11, b4ce5797b7fc52e851aa4afc54c4617fc12cbf72, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/model-typings@1.3.0
  - @rocket.chat/models@1.2.0
  - @rocket.chat/rest-typings@7.3.0
  - @rocket.chat/core-typings@7.3.0
  - @rocket.chat/core-services@0.7.5
  - @rocket.chat/instance-status@0.1.13
  - @rocket.chat/network-broker@0.1.5

  </details>

## 0.3.13-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.5
  - @rocket.chat/rest-typings@7.3.0-rc.5
  - @rocket.chat/core-services@0.7.5-rc.5
  - @rocket.chat/model-typings@1.3.0-rc.5
  - @rocket.chat/models@1.2.0-rc.5
  - @rocket.chat/network-broker@0.1.5-rc.5
  - @rocket.chat/instance-status@0.1.13-rc.5

  </details>

## 0.3.13-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.4
  - @rocket.chat/rest-typings@7.3.0-rc.4
  - @rocket.chat/core-services@0.7.5-rc.4
  - @rocket.chat/model-typings@1.3.0-rc.4
  - @rocket.chat/models@1.2.0-rc.4
  - @rocket.chat/network-broker@0.1.5-rc.4
  - @rocket.chat/instance-status@0.1.13-rc.4

  </details>

## 0.3.13-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.3
  - @rocket.chat/rest-typings@7.3.0-rc.3
  - @rocket.chat/core-services@0.7.5-rc.3
  - @rocket.chat/model-typings@1.3.0-rc.3
  - @rocket.chat/models@1.2.0-rc.3
  - @rocket.chat/network-broker@0.1.5-rc.3
  - @rocket.chat/instance-status@0.1.13-rc.3

  </details>

## 0.3.13-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.2
  - @rocket.chat/rest-typings@7.3.0-rc.2
  - @rocket.chat/core-services@0.7.5-rc.2
  - @rocket.chat/model-typings@1.3.0-rc.2
  - @rocket.chat/models@1.2.0-rc.2
  - @rocket.chat/network-broker@0.1.5-rc.2
  - @rocket.chat/instance-status@0.1.13-rc.2

  </details>

## 0.3.13-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.1
  - @rocket.chat/rest-typings@7.3.0-rc.1
  - @rocket.chat/core-services@0.7.5-rc.1
  - @rocket.chat/model-typings@1.3.0-rc.1
  - @rocket.chat/models@1.2.0-rc.1
  - @rocket.chat/network-broker@0.1.5-rc.1
  - @rocket.chat/instance-status@0.1.13-rc.1

  </details>

## 0.3.13-rc.0

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [79cba772bd8ae0a1e084687b47e05f312e85078a, 5506c406f4a22145ece065ad2b797225e94423ca, c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, b4ce5797b7fc52e851aa4afc54c4617fc12cbf72, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/model-typings@1.3.0-rc.0
  - @rocket.chat/models@1.2.0-rc.0
  - @rocket.chat/rest-typings@7.3.0-rc.0
  - @rocket.chat/core-typings@7.3.0-rc.0
  - @rocket.chat/core-services@0.7.5-rc.0
  - @rocket.chat/instance-status@0.1.13-rc.0
  - @rocket.chat/network-broker@0.1.5-rc.0

  </details>

## 0.3.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.1
  - @rocket.chat/rest-typings@7.2.1
  - @rocket.chat/core-services@0.7.4
  - @rocket.chat/model-typings@1.2.1
  - @rocket.chat/network-broker@0.1.4
  - @rocket.chat/models@1.1.1
  - @rocket.chat/instance-status@0.1.12

  </details>

## 0.3.11

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [b845fc0093cfaf59093d1e99ccaae77ab741354a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, f11efb4011db4efcdbf978d4b76671028daeed6e, c43220dcd8c1df86a6143d6553964ad2173903b3, 47f24c2fb795eee33cb021d56508298b8a548eec, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/rest-typings@7.2.0
  - @rocket.chat/instance-status@0.1.11
  - @rocket.chat/model-typings@1.2.0
  - @rocket.chat/core-typings@7.2.0
  - @rocket.chat/models@1.1.0
  - @rocket.chat/core-services@0.7.3
  - @rocket.chat/network-broker@0.1.3

  </details>

## 0.3.11-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.3
  - @rocket.chat/rest-typings@7.2.0-rc.3
  - @rocket.chat/core-services@0.7.3-rc.3
  - @rocket.chat/model-typings@1.2.0-rc.3
  - @rocket.chat/network-broker@0.1.3-rc.3
  - @rocket.chat/models@1.1.0-rc.3
  - @rocket.chat/instance-status@0.1.11-rc.3

  </details>

## 0.3.11-rc.2

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [c43220dcd8c1df86a6143d6553964ad2173903b3]:</summary>
  - @rocket.chat/models@1.1.0-rc.2
  - @rocket.chat/core-services@0.7.3-rc.2
  - @rocket.chat/core-typings@7.2.0-rc.2
  - @rocket.chat/rest-typings@7.2.0-rc.2
  - @rocket.chat/instance-status@0.1.11-rc.2
  - @rocket.chat/network-broker@0.1.3-rc.2
  - @rocket.chat/model-typings@1.2.0-rc.2

  </details>

## 0.3.11-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.1
  - @rocket.chat/rest-typings@7.2.0-rc.1
  - @rocket.chat/core-services@0.7.3-rc.1
  - @rocket.chat/model-typings@1.2.0-rc.1
  - @rocket.chat/network-broker@0.1.3-rc.1
  - @rocket.chat/models@1.1.0-rc.1
  - @rocket.chat/instance-status@0.1.11-rc.1

  </details>

## 0.3.11-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b845fc0093cfaf59093d1e99ccaae77ab741354a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, f11efb4011db4efcdbf978d4b76671028daeed6e, 47f24c2fb795eee33cb021d56508298b8a548eec, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/rest-typings@7.2.0-rc.0
  - @rocket.chat/instance-status@0.1.11-rc.0
  - @rocket.chat/model-typings@1.2.0-rc.0
  - @rocket.chat/core-typings@7.2.0-rc.0
  - @rocket.chat/models@1.1.0-rc.0
  - @rocket.chat/core-services@0.7.3-rc.0
  - @rocket.chat/network-broker@0.1.3-rc.0

  </details>

## 0.3.10

### Patch Changes

- ([#33596](https://github.com/RocketChat/Rocket.Chat/pull/33596)) Bump meteor to 3.0.4 and Node version to 20.18.0

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, e7edeac3bdd22da0a04b8e873d5a008e249fb4be, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0, 63ccadc012499e004445ad6bc6cd2ff777aecbd1]:</summary>
  - @rocket.chat/model-typings@1.1.0
  - @rocket.chat/core-typings@7.1.0
  - @rocket.chat/rest-typings@7.1.0
  - @rocket.chat/core-services@0.7.2
  - @rocket.chat/models@1.0.1
  - @rocket.chat/network-broker@0.1.2
  - @rocket.chat/instance-status@0.1.10

  </details>

## 0.3.10-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.3
  - @rocket.chat/rest-typings@7.1.0-rc.3
  - @rocket.chat/core-services@0.7.2-rc.3
  - @rocket.chat/model-typings@1.1.0-rc.3
  - @rocket.chat/network-broker@0.1.2-rc.3
  - @rocket.chat/models@1.0.1-rc.3
  - @rocket.chat/instance-status@0.1.10-rc.3

  </details>

## 0.3.10-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.2
  - @rocket.chat/rest-typings@7.1.0-rc.2
  - @rocket.chat/core-services@0.7.2-rc.2
  - @rocket.chat/model-typings@1.1.0-rc.2
  - @rocket.chat/network-broker@0.1.2-rc.2
  - @rocket.chat/models@1.0.1-rc.2
  - @rocket.chat/instance-status@0.1.10-rc.2

  </details>

## 0.3.10-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.1
  - @rocket.chat/rest-typings@7.1.0-rc.1
  - @rocket.chat/core-services@0.7.2-rc.1
  - @rocket.chat/model-typings@1.1.0-rc.1
  - @rocket.chat/network-broker@0.1.2-rc.1
  - @rocket.chat/models@1.0.1-rc.1
  - @rocket.chat/instance-status@0.1.10-rc.1

  </details>

## 0.3.10-rc.0

### Patch Changes

- ([#33596](https://github.com/RocketChat/Rocket.Chat/pull/33596)) Bump meteor to 3.0.4 and Node version to 20.18.0

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, e7edeac3bdd22da0a04b8e873d5a008e249fb4be, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0, 63ccadc012499e004445ad6bc6cd2ff777aecbd1]:</summary>
  - @rocket.chat/model-typings@1.1.0-rc.0
  - @rocket.chat/core-typings@7.1.0-rc.0
  - @rocket.chat/rest-typings@7.1.0-rc.0
  - @rocket.chat/core-services@0.7.2-rc.0
  - @rocket.chat/models@1.0.1-rc.0
  - @rocket.chat/network-broker@0.1.2-rc.0
  - @rocket.chat/instance-status@0.1.10-rc.0

  </details>

## 0.3.9

### Patch Changes

- ([#33770](https://github.com/RocketChat/Rocket.Chat/pull/33770)) Fixes page loading during reconnections

- <details><summary>Updated dependencies [3395c8290b, 6b5b91fd14, d1e14a0a85, bcacbb1cee, b167db0b37, f4365b7dd4, d9fe5bbe0b, b338807d76, bf05700542, 1bdfd201b1, 3ea02d3cc1, e3629e065b, b19ae4dbc7, 03d148524b, 3f9c3f1f52, 81998f3450, 2bc9692de0, 50943a02e8, 509143d6dd, fa501ecb53]:</summary>
  - @rocket.chat/rest-typings@7.0.0
  - @rocket.chat/core-services@0.7.1
  - @rocket.chat/model-typings@1.0.0
  - @rocket.chat/core-typings@7.0.0
  - @rocket.chat/models@1.0.0
  - @rocket.chat/network-broker@0.1.1
  - @rocket.chat/instance-status@0.1.9

  </details>

## 0.3.9-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.6
  - @rocket.chat/rest-typings@7.0.0-rc.6
  - @rocket.chat/core-services@0.7.1-rc.6
  - @rocket.chat/model-typings@1.0.0-rc.6
  - @rocket.chat/network-broker@0.1.1-rc.6
  - @rocket.chat/models@1.0.0-rc.6
  - @rocket.chat/instance-status@0.1.9-rc.6

  </details>

## 0.3.9-rc.5

### Patch Changes

- <details><summary>Updated dependencies [d1e14a0a85, bf05700542, 1bdfd201b1, 2bc9692de0]:</summary>
  - @rocket.chat/rest-typings@7.0.0-rc.5
  - @rocket.chat/core-services@0.7.1-rc.5
  - @rocket.chat/network-broker@0.1.1-rc.5
  - @rocket.chat/core-typings@7.0.0-rc.5
  - @rocket.chat/model-typings@1.0.0-rc.5
  - @rocket.chat/models@1.0.0-rc.5
  - @rocket.chat/instance-status@0.1.9-rc.5

  </details>

## 0.3.9-rc.4

### Patch Changes

- ([#33770](https://github.com/RocketChat/Rocket.Chat/pull/33770)) Fixes page loading during reconnections

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.4
  - @rocket.chat/rest-typings@7.0.0-rc.4
  - @rocket.chat/core-services@0.7.1-rc.4
  - @rocket.chat/model-typings@1.0.0-rc.4
  - @rocket.chat/network-broker@0.1.1-rc.4
  - @rocket.chat/models@1.0.0-rc.4
  - @rocket.chat/instance-status@0.1.9-rc.4

  </details>

## 0.3.9-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.3
  - @rocket.chat/rest-typings@7.0.0-rc.3
  - @rocket.chat/core-services@0.7.1-rc.3
  - @rocket.chat/model-typings@1.0.0-rc.3
  - @rocket.chat/network-broker@0.1.1-rc.3
  - @rocket.chat/models@1.0.0-rc.3
  - @rocket.chat/instance-status@0.1.9-rc.3

  </details>

## 0.3.9-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.2
  - @rocket.chat/rest-typings@7.0.0-rc.2
  - @rocket.chat/core-services@0.7.1-rc.2
  - @rocket.chat/model-typings@1.0.0-rc.2
  - @rocket.chat/network-broker@0.1.1-rc.2
  - @rocket.chat/models@1.0.0-rc.2
  - @rocket.chat/instance-status@0.1.9-rc.2

  </details>

## 0.3.9-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.1
  - @rocket.chat/rest-typings@7.0.0-rc.1
  - @rocket.chat/core-services@0.7.1-rc.1
  - @rocket.chat/model-typings@1.0.0-rc.1
  - @rocket.chat/network-broker@0.1.1-rc.1
  - @rocket.chat/models@1.0.0-rc.1
  - @rocket.chat/instance-status@0.1.9-rc.1

  </details>

## 0.3.9-rc.0

### Patch Changes

- <details><summary>Updated dependencies [3395c8290b, 6b5b91fd14, 7726d68374, bcacbb1cee, b167db0b37, f4365b7dd4, d9fe5bbe0b, b338807d76, 3ea02d3cc1, e3629e065b, b19ae4dbc7, 03d148524b, 3f9c3f1f52, 81998f3450, 50943a02e8, 509143d6dd, fa501ecb53]:</summary>
  - @rocket.chat/rest-typings@7.0.0-rc.0
  - @rocket.chat/core-typings@7.0.0-rc.0
  - @rocket.chat/model-typings@1.0.0-rc.0
  - @rocket.chat/core-services@0.7.1-rc.0
  - @rocket.chat/models@1.0.0-rc.0
  - @rocket.chat/network-broker@0.1.1-rc.0
  - @rocket.chat/instance-status@0.1.9-rc.0

  </details>

## 0.3.8

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 9eaefdc892, 274f4f5881, 532f08819e, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/model-typings@0.8.0
  - @rocket.chat/rest-typings@6.13.0
  - @rocket.chat/core-typings@6.13.0
  - @rocket.chat/core-services@0.7.0
  - @rocket.chat/models@0.3.0
  - @rocket.chat/instance-status@0.1.8

  </details>

## 0.3.8-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.6
  - @rocket.chat/rest-typings@6.13.0-rc.6
  - @rocket.chat/core-services@0.7.0-rc.6
  - @rocket.chat/model-typings@0.8.0-rc.6
  - @rocket.chat/models@0.3.0-rc.6
  - @rocket.chat/instance-status@0.1.8-rc.6

  </details>

## 0.3.8-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.5
  - @rocket.chat/rest-typings@6.13.0-rc.5
  - @rocket.chat/core-services@0.7.0-rc.5
  - @rocket.chat/model-typings@0.8.0-rc.5
  - @rocket.chat/models@0.3.0-rc.5
  - @rocket.chat/instance-status@0.1.8-rc.5

  </details>

## 0.3.8-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.4
  - @rocket.chat/rest-typings@6.13.0-rc.4
  - @rocket.chat/core-services@0.7.0-rc.4
  - @rocket.chat/model-typings@0.8.0-rc.4
  - @rocket.chat/models@0.3.0-rc.4
  - @rocket.chat/instance-status@0.1.8-rc.4

  </details>

## 0.3.8-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.3
  - @rocket.chat/rest-typings@6.13.0-rc.3
  - @rocket.chat/core-services@0.7.0-rc.3
  - @rocket.chat/model-typings@0.8.0-rc.3
  - @rocket.chat/models@0.3.0-rc.3
  - @rocket.chat/instance-status@0.1.8-rc.3

  </details>

## 0.3.8-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.2
  - @rocket.chat/rest-typings@6.13.0-rc.2
  - @rocket.chat/core-services@0.7.0-rc.2
  - @rocket.chat/model-typings@0.8.0-rc.2
  - @rocket.chat/models@0.3.0-rc.2
  - @rocket.chat/instance-status@0.1.8-rc.2

  </details>

## 0.3.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.1
  - @rocket.chat/rest-typings@6.13.0-rc.1
  - @rocket.chat/core-services@0.7.0-rc.1
  - @rocket.chat/model-typings@0.8.0-rc.1
  - @rocket.chat/models@0.3.0-rc.1
  - @rocket.chat/instance-status@0.1.8-rc.1

  </details>

## 0.3.8-rc.0

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 9eaefdc892, 274f4f5881, 532f08819e, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.0
  - @rocket.chat/rest-typings@6.13.0-rc.0
  - @rocket.chat/core-typings@6.13.0-rc.0
  - @rocket.chat/core-services@0.7.0-rc.0
  - @rocket.chat/models@0.3.0-rc.0
  - @rocket.chat/instance-status@0.1.7-rc.0

  </details>

## 0.3.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.6.1
  - @rocket.chat/core-typings@6.12.1
  - @rocket.chat/rest-typings@6.12.1
  - @rocket.chat/model-typings@0.7.1
  - @rocket.chat/models@0.2.4
  - @rocket.chat/instance-status@0.1.7

  </details>

## 0.3.6

### Patch Changes

- <details><summary>Updated dependencies [7f88158036, b764c415dc, 7937ff741a, a14c0678bb, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/model-typings@0.7.0
  - @rocket.chat/rest-typings@6.12.0
  - @rocket.chat/core-typings@6.12.0
  - @rocket.chat/core-services@0.6.0
  - @rocket.chat/models@0.2.3
  - @rocket.chat/instance-status@0.1.6

  </details>

## 0.3.6-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.6
  - @rocket.chat/rest-typings@6.12.0-rc.6
  - @rocket.chat/core-services@0.6.0-rc.6
  - @rocket.chat/model-typings@0.7.0-rc.6
  - @rocket.chat/models@0.2.3-rc.6
  - @rocket.chat/instance-status@0.1.6-rc.6

  </details>

## 0.3.6-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.5
  - @rocket.chat/rest-typings@6.12.0-rc.5
  - @rocket.chat/core-services@0.6.0-rc.5
  - @rocket.chat/model-typings@0.7.0-rc.5
  - @rocket.chat/models@0.2.3-rc.5
  - @rocket.chat/instance-status@0.1.6-rc.5

  </details>

## 0.3.6-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.4
  - @rocket.chat/rest-typings@6.12.0-rc.4
  - @rocket.chat/core-services@0.6.0-rc.4
  - @rocket.chat/model-typings@0.7.0-rc.4
  - @rocket.chat/models@0.2.3-rc.4
  - @rocket.chat/instance-status@0.1.6-rc.4

  </details>

## 0.3.6-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.3
  - @rocket.chat/rest-typings@6.12.0-rc.3
  - @rocket.chat/core-services@0.6.0-rc.3
  - @rocket.chat/model-typings@0.7.0-rc.3
  - @rocket.chat/models@0.2.2-rc.3
  - @rocket.chat/instance-status@0.1.5-rc.3

  </details>

## 0.3.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.2
  - @rocket.chat/rest-typings@6.12.0-rc.2
  - @rocket.chat/core-services@0.6.0-rc.2
  - @rocket.chat/model-typings@0.7.0-rc.2
  - @rocket.chat/models@0.2.2-rc.2
  - @rocket.chat/instance-status@0.1.5-rc.2

  </details>

## 0.3.5-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.1
  - @rocket.chat/rest-typings@6.12.0-rc.1
  - @rocket.chat/core-services@0.6.0-rc.1
  - @rocket.chat/model-typings@0.7.0-rc.1
  - @rocket.chat/models@0.2.2-rc.1
  - @rocket.chat/instance-status@0.1.5-rc.1

  </details>

## 0.3.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7f88158036, b764c415dc, 7937ff741a, a14c0678bb, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.0
  - @rocket.chat/rest-typings@6.12.0-rc.0
  - @rocket.chat/core-typings@6.12.0-rc.0
  - @rocket.chat/core-services@0.6.0-rc.0
  - @rocket.chat/models@0.2.1-rc.0
  - @rocket.chat/instance-status@0.1.4-rc.0

  </details>

## 0.3.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.2
  - @rocket.chat/rest-typings@6.11.2
  - @rocket.chat/core-services@0.5.2
  - @rocket.chat/model-typings@0.6.2
  - @rocket.chat/ui-contexts@9.0.2
  - @rocket.chat/models@0.2.2
  - @rocket.chat/instance-status@0.1.5

  </details>

## 0.3.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.1
  - @rocket.chat/rest-typings@6.11.1
  - @rocket.chat/core-services@0.5.1
  - @rocket.chat/model-typings@0.6.1
  - @rocket.chat/ui-contexts@9.0.1
  - @rocket.chat/models@0.2.1
  - @rocket.chat/instance-status@0.1.4

  </details>

## 0.3.3

### Patch Changes

- ([#32719](https://github.com/RocketChat/Rocket.Chat/pull/32719)) Added the `user` param to apps-engine update method call, allowing apps' new `onUpdate` hook to know who triggered the update.

- <details><summary>Updated dependencies [439faa87d3, 03c8b066f9, 2d89a0c448, 439faa87d3, 24f7df4894, 4e8aa575a6, 03c8b066f9, 264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/model-typings@0.6.0
  - @rocket.chat/core-services@0.5.0
  - @rocket.chat/core-typings@6.11.0
  - @rocket.chat/ui-contexts@9.0.0
  - @rocket.chat/models@0.2.0
  - @rocket.chat/rest-typings@6.11.0
  - @rocket.chat/instance-status@0.1.3

  </details>

## 0.3.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.6
  - @rocket.chat/rest-typings@6.11.0-rc.6
  - @rocket.chat/core-services@0.5.0-rc.6
  - @rocket.chat/model-typings@0.6.0-rc.6
  - @rocket.chat/ui-contexts@9.0.0-rc.6
  - @rocket.chat/models@0.2.0-rc.6
  - @rocket.chat/instance-status@0.1.3-rc.6

  </details>

## 0.3.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.5
  - @rocket.chat/rest-typings@6.11.0-rc.5
  - @rocket.chat/core-services@0.5.0-rc.5
  - @rocket.chat/model-typings@0.6.0-rc.5
  - @rocket.chat/ui-contexts@9.0.0-rc.5
  - @rocket.chat/models@0.2.0-rc.5
  - @rocket.chat/instance-status@0.1.3-rc.5

  </details>

## 0.3.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.4
  - @rocket.chat/rest-typings@6.11.0-rc.4
  - @rocket.chat/core-services@0.5.0-rc.4
  - @rocket.chat/model-typings@0.6.0-rc.4
  - @rocket.chat/ui-contexts@9.0.0-rc.4
  - @rocket.chat/models@0.2.0-rc.4
  - @rocket.chat/instance-status@0.1.3-rc.4

  </details>

## 0.3.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.3
  - @rocket.chat/rest-typings@6.11.0-rc.3
  - @rocket.chat/core-services@0.5.0-rc.3
  - @rocket.chat/model-typings@0.6.0-rc.3
  - @rocket.chat/ui-contexts@9.0.0-rc.3
  - @rocket.chat/models@0.2.0-rc.3
  - @rocket.chat/instance-status@0.1.3-rc.3

  </details>

## 0.3.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.2
  - @rocket.chat/rest-typings@6.11.0-rc.2
  - @rocket.chat/core-services@0.5.0-rc.2
  - @rocket.chat/model-typings@0.6.0-rc.2
  - @rocket.chat/ui-contexts@9.0.0-rc.2
  - @rocket.chat/models@0.2.0-rc.2
  - @rocket.chat/instance-status@0.1.3-rc.2

  </details>

## 0.3.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.1
  - @rocket.chat/rest-typings@6.11.0-rc.1
  - @rocket.chat/core-services@0.5.0-rc.1
  - @rocket.chat/model-typings@0.6.0-rc.1
  - @rocket.chat/ui-contexts@9.0.0-rc.1
  - @rocket.chat/models@0.2.0-rc.1
  - @rocket.chat/instance-status@0.1.2-rc.1

  </details>

## 0.3.3-rc.0

### Patch Changes

- ([#32719](https://github.com/RocketChat/Rocket.Chat/pull/32719)) Added the `user` param to apps-engine update method call, allowing apps' new `onUpdate` hook to know who triggered the update.

- <details><summary>Updated dependencies [439faa87d3, 03c8b066f9, 2d89a0c448, 439faa87d3, 24f7df4894, 4e8aa575a6, 03c8b066f9, 264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.0
  - @rocket.chat/core-services@0.5.0-rc.0
  - @rocket.chat/core-typings@6.11.0-rc.0
  - @rocket.chat/ui-contexts@9.0.0-rc.0
  - @rocket.chat/models@0.2.0-rc.0
  - @rocket.chat/rest-typings@6.11.0-rc.0
  - @rocket.chat/instance-status@0.1.2-rc.0

  </details>

## 0.3.2

### Patch Changes

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that prevented apps from being updated or uninstalled in some cases

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that prevented apps from handling errors during execution in some cases

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Improved Apps-Engine installation to prevent start up errors on manual installation setups

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that caused the video conference button on rooms to not recognize a video conference provider app in some cases

- <details><summary>Updated dependencies [ca6a9d8de8, ca6a9d8de8, ca6a9d8de8, ca6a9d8de8]:</summary>
  - @rocket.chat/core-services@0.4.2
  - @rocket.chat/core-typings@6.10.2
  - @rocket.chat/rest-typings@6.10.2
  - @rocket.chat/model-typings@0.5.2
  - @rocket.chat/ui-contexts@8.0.2
  - @rocket.chat/models@0.1.2
  - @rocket.chat/instance-status@0.1.2

  </details>

## 0.3.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.1
  - @rocket.chat/rest-typings@6.10.1
  - @rocket.chat/core-services@0.4.1
  - @rocket.chat/model-typings@0.5.1
  - @rocket.chat/ui-contexts@8.0.1
  - @rocket.chat/models@0.1.1
  - @rocket.chat/instance-status@0.1.1

  </details>

## 0.3.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [1240c874a5, eaf2f11a6c, 5f95c4ec6b, 495628bce0, f75a2cb4bb, 07c4ca0621, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0
  - @rocket.chat/model-typings@0.5.0
  - @rocket.chat/rest-typings@6.10.0
  - @rocket.chat/instance-status@0.1.0
  - @rocket.chat/core-services@0.4.0
  - @rocket.chat/ui-contexts@8.0.0
  - @rocket.chat/models@0.1.0

  </details>

## 0.3.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.7
  - @rocket.chat/rest-typings@6.10.0-rc.7
  - @rocket.chat/core-services@0.4.0-rc.7
  - @rocket.chat/model-typings@0.5.0-rc.7
  - @rocket.chat/ui-contexts@8.0.0-rc.7
  - @rocket.chat/models@0.1.0-rc.7
  - @rocket.chat/instance-status@0.1.0-rc.7

  </details>

## 0.3.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.6
  - @rocket.chat/rest-typings@6.10.0-rc.6
  - @rocket.chat/core-services@0.4.0-rc.6
  - @rocket.chat/model-typings@0.5.0-rc.6
  - @rocket.chat/ui-contexts@8.0.0-rc.6
  - @rocket.chat/models@0.1.0-rc.6
  - @rocket.chat/instance-status@0.1.0-rc.6

  </details>

## 0.3.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.5
  - @rocket.chat/rest-typings@6.10.0-rc.5
  - @rocket.chat/core-services@0.4.0-rc.5
  - @rocket.chat/model-typings@0.5.0-rc.5
  - @rocket.chat/ui-contexts@8.0.0-rc.5
  - @rocket.chat/models@0.1.0-rc.5
  - @rocket.chat/instance-status@0.1.0-rc.5

  </details>

## 0.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.4
  - @rocket.chat/rest-typings@6.10.0-rc.4
  - @rocket.chat/core-services@0.4.0-rc.4
  - @rocket.chat/model-typings@0.5.0-rc.4
  - @rocket.chat/ui-contexts@8.0.0-rc.4
  - @rocket.chat/models@0.1.0-rc.4
  - @rocket.chat/instance-status@0.1.0-rc.4

  </details>

## 0.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.3
  - @rocket.chat/rest-typings@6.10.0-rc.3
  - @rocket.chat/core-services@0.4.0-rc.3
  - @rocket.chat/model-typings@0.5.0-rc.3
  - @rocket.chat/ui-contexts@8.0.0-rc.3
  - @rocket.chat/models@0.1.0-rc.3
  - @rocket.chat/instance-status@0.1.0-rc.3

  </details>

## 0.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.2
  - @rocket.chat/rest-typings@6.10.0-rc.2
  - @rocket.chat/core-services@0.4.0-rc.2
  - @rocket.chat/model-typings@0.5.0-rc.2
  - @rocket.chat/ui-contexts@8.0.0-rc.2
  - @rocket.chat/models@0.1.0-rc.2
  - @rocket.chat/instance-status@0.1.0-rc.2

  </details>

## 0.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.1
  - @rocket.chat/rest-typings@6.10.0-rc.1
  - @rocket.chat/core-services@0.4.0-rc.1
  - @rocket.chat/model-typings@0.5.0-rc.1
  - @rocket.chat/ui-contexts@8.0.0-rc.1
  - @rocket.chat/models@0.1.0-rc.1
  - @rocket.chat/instance-status@0.1.0-rc.1

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [1240c874a5, eaf2f11a6c, 5f95c4ec6b, 495628bce0, f75a2cb4bb, 07c4ca0621, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.0
  - @rocket.chat/model-typings@0.5.0-rc.0
  - @rocket.chat/rest-typings@6.10.0-rc.0
  - @rocket.chat/instance-status@0.1.0-rc.0
  - @rocket.chat/core-services@0.4.0-rc.0
  - @rocket.chat/ui-contexts@8.0.0-rc.0
  - @rocket.chat/models@0.1.0-rc.0

## 0.2.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.3
  - @rocket.chat/rest-typings@6.9.3
  - @rocket.chat/core-services@0.3.18
  - @rocket.chat/model-typings@0.4.4
  - @rocket.chat/ui-contexts@7.0.3
  - @rocket.chat/models@0.0.42
  - @rocket.chat/instance-status@0.0.42

  </details>

## 0.2.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.2
  - @rocket.chat/rest-typings@6.9.2
  - @rocket.chat/core-services@0.3.17
  - @rocket.chat/model-typings@0.4.3
  - @rocket.chat/ui-contexts@7.0.2
  - @rocket.chat/models@0.0.41
  - @rocket.chat/instance-status@0.0.41

  </details>

## 0.2.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.1
  - @rocket.chat/rest-typings@6.9.1
  - @rocket.chat/core-services@0.3.16
  - @rocket.chat/model-typings@0.4.2
  - @rocket.chat/ui-contexts@7.0.1
  - @rocket.chat/models@0.0.40
  - @rocket.chat/instance-status@0.0.40

  </details>

## 0.2.14

### Patch Changes

- <details><summary>Updated dependencies [ff4e396416, ad86761209, f83bd56cc5, 724ba3a729, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0
  - @rocket.chat/core-services@0.3.15
  - @rocket.chat/rest-typings@6.9.0
  - @rocket.chat/model-typings@0.4.1
  - @rocket.chat/ui-contexts@7.0.0
  - @rocket.chat/models@0.0.39
  - @rocket.chat/instance-status@0.0.39

  </details>

## 0.2.14-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.2
  - @rocket.chat/rest-typings@6.9.0-rc.2
  - @rocket.chat/core-services@0.3.15-rc.2
  - @rocket.chat/model-typings@0.4.1-rc.2
  - @rocket.chat/ui-contexts@7.0.0-rc.2
  - @rocket.chat/models@0.0.39-rc.2
  - @rocket.chat/instance-status@0.0.39-rc.2

  </details>

## 0.2.14-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.1
  - @rocket.chat/rest-typings@6.9.0-rc.1
  - @rocket.chat/core-services@0.3.15-rc.1
  - @rocket.chat/model-typings@0.4.1-rc.1
  - @rocket.chat/ui-contexts@7.0.0-rc.1
  - @rocket.chat/models@0.0.39-rc.1
  - @rocket.chat/instance-status@0.0.39-rc.1

  </details>

## 0.2.14-rc.0

### Patch Changes

- <details><summary>Updated dependencies [ff4e396416, ad86761209, f83bd56cc5, 724ba3a729, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.0
  - @rocket.chat/core-services@0.3.15-rc.0
  - @rocket.chat/rest-typings@6.9.0-rc.0
  - @rocket.chat/model-typings@0.4.1-rc.0
  - @rocket.chat/ui-contexts@7.0.0-rc.0
  - @rocket.chat/models@0.0.39-rc.0
  - @rocket.chat/instance-status@0.0.39-rc.0

  </details>

## 0.2.13

### Patch Changes

- ([#32374](https://github.com/RocketChat/Rocket.Chat/pull/32374)) Fixed an issue with some apps that didn't implement executeViewCloseHandler. This causes opened modals to be open forever on UI (unless Esc was clicked). This is because when the UI attempts to close it, it calls the aforementioned handler, and since it didn't exist, apps engine errored out.

  This returned an empty response to the UI, which ignored the response and continued to show the view.

- <details><summary>Updated dependencies [845fd64f45, c47a8e3514, 9a6a7d0a40, da45cb6998, 845fd64f45, b94ca7c30b, 9902554388, 8b0986d15a, 4aba7c8a26, c0d54d742a]:</summary>
  - @rocket.chat/rest-typings@6.8.0
  - @rocket.chat/core-typings@6.8.0
  - @rocket.chat/model-typings@0.4.0
  - @rocket.chat/core-services@0.3.14
  - @rocket.chat/ui-contexts@6.0.0
  - @rocket.chat/models@0.0.38
  - @rocket.chat/instance-status@0.0.38

  </details>

## 0.2.13-rc.2

### Patch Changes

- ([#32374](https://github.com/RocketChat/Rocket.Chat/pull/32374)) Fixed an issue with some apps that didn't implement executeViewCloseHandler. This causes opened modals to be open forever on UI (unless Esc was clicked). This is because when the UI attempts to close it, it calls the aforementioned handler, and since it didn't exist, apps engine errored out.

  This returned an empty response to the UI, which ignored the response and continued to show the view.

- <details><summary>Updated dependencies [b94ca7c30b]:</summary>
  - @rocket.chat/core-services@0.3.14-rc.2
  - @rocket.chat/core-typings@6.8.0-rc.2
  - @rocket.chat/rest-typings@6.8.0-rc.2
  - @rocket.chat/model-typings@0.4.0-rc.2
  - @rocket.chat/ui-contexts@6.0.0-rc.2
  - @rocket.chat/models@0.0.38-rc.2
  - @rocket.chat/instance-status@0.0.38-rc.2

  </details>

## 0.2.13-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.1
  - @rocket.chat/rest-typings@6.8.0-rc.1
  - @rocket.chat/core-services@0.3.13-rc.1
  - @rocket.chat/model-typings@0.4.0-rc.1
  - @rocket.chat/ui-contexts@6.0.0-rc.1
  - @rocket.chat/models@0.0.37-rc.1
  - @rocket.chat/instance-status@0.0.37-rc.1

  </details>

## 0.2.13-rc.0

### Patch Changes

- <details><summary>Updated dependencies [845fd64f45, c47a8e3514, 9a6a7d0a40, da45cb6998, 845fd64f45, 9902554388, 8b0986d15a, 4aba7c8a26, c0d54d742a]:</summary>
  - @rocket.chat/rest-typings@6.8.0-rc.0
  - @rocket.chat/core-typings@6.8.0-rc.0
  - @rocket.chat/model-typings@0.4.0-rc.0
  - @rocket.chat/core-services@0.3.12-rc.0
  - @rocket.chat/ui-contexts@6.0.0-rc.0
  - @rocket.chat/models@0.0.36-rc.0
  - @rocket.chat/instance-status@0.0.36-rc.0

## 0.2.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.2
  - @rocket.chat/rest-typings@6.7.2
  - @rocket.chat/core-services@0.3.13
  - @rocket.chat/model-typings@0.3.9
  - @rocket.chat/ui-contexts@5.0.2
  - @rocket.chat/models@0.0.37
  - @rocket.chat/instance-status@0.0.37

  </details>

## 0.2.11

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.1
  - @rocket.chat/rest-typings@6.7.1
  - @rocket.chat/core-services@0.3.12
  - @rocket.chat/model-typings@0.3.8
  - @rocket.chat/ui-contexts@5.0.1
  - @rocket.chat/models@0.0.36
  - @rocket.chat/instance-status@0.0.36

  </details>

## 0.2.10

### Patch Changes

- ([#32085](https://github.com/RocketChat/Rocket.Chat/pull/32085)) Fixed an internal server error when using the backwards compatibility flag to connect to the real time API for listening to all server message notifications.

- ([#31833](https://github.com/RocketChat/Rocket.Chat/pull/31833)) Fix web UI not showing users presence updating to offline

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, d1b1ffe9e5, 0570f6740a, b9e897a8f5, b876e4e0fc, e203c40471]:</summary>
  - @rocket.chat/core-typings@6.7.0
  - @rocket.chat/rest-typings@6.7.0
  - @rocket.chat/model-typings@0.3.7
  - @rocket.chat/core-services@0.3.11
  - @rocket.chat/models@0.0.35
  - @rocket.chat/ui-contexts@5.0.0
  - @rocket.chat/instance-status@0.0.35

  </details>

## 0.2.10-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.4
  - @rocket.chat/rest-typings@6.7.0-rc.4
  - @rocket.chat/core-services@0.3.11-rc.4
  - @rocket.chat/model-typings@0.3.7-rc.4
  - @rocket.chat/ui-contexts@5.0.0-rc.4
  - @rocket.chat/models@0.0.35-rc.4
  - @rocket.chat/instance-status@0.0.35-rc.4

  </details>

## 0.2.10-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.3
  - @rocket.chat/rest-typings@6.7.0-rc.3
  - @rocket.chat/core-services@0.3.11-rc.3
  - @rocket.chat/model-typings@0.3.7-rc.3
  - @rocket.chat/ui-contexts@5.0.0-rc.3
  - @rocket.chat/models@0.0.35-rc.3
  - @rocket.chat/instance-status@0.0.35-rc.3

  </details>

## 0.2.10-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.2
  - @rocket.chat/rest-typings@6.7.0-rc.2
  - @rocket.chat/core-services@0.3.11-rc.2
  - @rocket.chat/model-typings@0.3.7-rc.2
  - @rocket.chat/ui-contexts@5.0.0-rc.2
  - @rocket.chat/models@0.0.35-rc.2
  - @rocket.chat/instance-status@0.0.35-rc.2

  </details>

## 0.2.10-rc.1

### Patch Changes

- ([#32085](https://github.com/RocketChat/Rocket.Chat/pull/32085)) Fixed an internal server error when using the backwards compatibility flag to connect to the real time API for listening to all server message notifications.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.1
  - @rocket.chat/rest-typings@6.7.0-rc.1
  - @rocket.chat/core-services@0.3.11-rc.1
  - @rocket.chat/model-typings@0.3.7-rc.1
  - @rocket.chat/ui-contexts@5.0.0-rc.1
  - @rocket.chat/models@0.0.35-rc.1
  - @rocket.chat/instance-status@0.0.35-rc.1

  </details>

## 0.2.10-rc.0

### Patch Changes

- ([#31833](https://github.com/RocketChat/Rocket.Chat/pull/31833)) Fix web UI not showing users presence updating to offline

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, d1b1ffe9e5, 0570f6740a, b9e897a8f5, b876e4e0fc, e203c40471]:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.0
  - @rocket.chat/rest-typings@6.7.0-rc.0
  - @rocket.chat/model-typings@0.3.7-rc.0
  - @rocket.chat/core-services@0.3.11-rc.0
  - @rocket.chat/models@0.0.35-rc.0
  - @rocket.chat/ui-contexts@5.0.0-rc.0
  - @rocket.chat/instance-status@0.0.35-rc.0

  </details>

## 0.2.9

### Patch Changes

- <details><summary>Updated dependencies [ada096901a]:</summary>
  - @rocket.chat/models@0.0.34
  - @rocket.chat/core-services@0.3.10
  - @rocket.chat/instance-status@0.0.34
  - @rocket.chat/core-typings@6.6.6
  - @rocket.chat/rest-typings@6.6.6
  - @rocket.chat/model-typings@0.3.6
  - @rocket.chat/ui-contexts@4.0.6

  </details>

## 0.2.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.5
  - @rocket.chat/core-typings@6.6.5
  - @rocket.chat/rest-typings@6.6.5
  - @rocket.chat/core-services@0.3.9
  - @rocket.chat/model-typings@0.3.5
  - @rocket.chat/models@0.0.33
  - @rocket.chat/instance-status@0.0.33

  </details>

## 0.2.7

### Patch Changes

- <details><summary>Updated dependencies [c2872a93f2]:</summary>
  - @rocket.chat/core-services@0.3.8
  - @rocket.chat/core-typings@6.6.4
  - @rocket.chat/rest-typings@6.6.4
  - @rocket.chat/model-typings@0.3.4
  - @rocket.chat/ui-contexts@4.0.4
  - @rocket.chat/models@0.0.32
  - @rocket.chat/instance-status@0.0.32

  </details>

## 0.2.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.3
  - @rocket.chat/rest-typings@6.6.3
  - @rocket.chat/core-services@0.3.7
  - @rocket.chat/model-typings@0.3.3
  - @rocket.chat/ui-contexts@4.0.3
  - @rocket.chat/models@0.0.31
  - @rocket.chat/instance-status@0.0.31

  </details>

## 0.2.5

### Patch Changes

- ([#31833](https://github.com/RocketChat/Rocket.Chat/pull/31833)) Fix web UI not showing users presence updating to offline

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.2
  - @rocket.chat/core-typings@6.6.2
  - @rocket.chat/rest-typings@6.6.2
  - @rocket.chat/core-services@0.3.6
  - @rocket.chat/model-typings@0.3.2
  - @rocket.chat/models@0.0.30
  - @rocket.chat/instance-status@0.0.30

  </details>

## 0.2.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.1
  - @rocket.chat/rest-typings@6.6.1
  - @rocket.chat/core-services@0.3.5
  - @rocket.chat/model-typings@0.3.1
  - @rocket.chat/ui-contexts@4.0.1
  - @rocket.chat/models@0.0.29
  - @rocket.chat/instance-status@0.0.29

  </details>

## 0.2.4

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- ([#31371](https://github.com/RocketChat/Rocket.Chat/pull/31371)) Fixed an issue that caused login buttons to not be reactively removed from the login page when the related authentication service was disabled by an admin.

- <details><summary>Updated dependencies [b223cbde14, b2b0035162, dbb08ef948, fae558bd5d, 748e57984d, 7c6198f49f, 9a6e9b4e28, fdd9852079, 2260c04ec6, c8ab6583dc, e7d3cdeef0, b4b2cd20a8]:</summary>
  - @rocket.chat/instance-status@0.0.28
  - @rocket.chat/core-services@0.3.4
  - @rocket.chat/model-typings@0.3.0
  - @rocket.chat/core-typings@6.6.0
  - @rocket.chat/rest-typings@6.6.0
  - @rocket.chat/ui-contexts@4.0.0
  - @rocket.chat/logger@0.0.2
  - @rocket.chat/models@0.0.28

  </details>

## 0.2.4-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.7
  - @rocket.chat/rest-typings@6.6.0-rc.7
  - @rocket.chat/core-services@0.3.4-rc.7
  - @rocket.chat/model-typings@0.3.0-rc.7
  - @rocket.chat/ui-contexts@4.0.0-rc.7
  - @rocket.chat/models@0.0.28-rc.7
  - @rocket.chat/instance-status@0.0.28-rc.7

  </details>

## 0.2.4-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.6
  - @rocket.chat/rest-typings@6.6.0-rc.6
  - @rocket.chat/core-services@0.3.4-rc.6
  - @rocket.chat/model-typings@0.3.0-rc.6
  - @rocket.chat/ui-contexts@4.0.0-rc.6
  - @rocket.chat/models@0.0.28-rc.6
  - @rocket.chat/instance-status@0.0.28-rc.6

  </details>

## 0.2.4-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.5
  - @rocket.chat/rest-typings@6.6.0-rc.5
  - @rocket.chat/core-services@0.3.4-rc.5
  - @rocket.chat/model-typings@0.3.0-rc.5
  - @rocket.chat/ui-contexts@4.0.0-rc.5
  - @rocket.chat/models@0.0.28-rc.5
  - @rocket.chat/instance-status@0.0.28-rc.5

  </details>

## 0.2.4-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.4
- @rocket.chat/rest-typings@6.6.0-rc.4
- @rocket.chat/core-services@0.3.4-rc.4
- @rocket.chat/model-typings@0.3.0-rc.4
- @rocket.chat/ui-contexts@4.0.0-rc.4
- @rocket.chat/models@0.0.28-rc.4
- @rocket.chat/instance-status@0.0.28-rc.4

## 0.2.4-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.3
- @rocket.chat/rest-typings@6.6.0-rc.3
- @rocket.chat/core-services@0.3.4-rc.3
- @rocket.chat/model-typings@0.3.0-rc.3
- @rocket.chat/ui-contexts@4.0.0-rc.3
- @rocket.chat/models@0.0.28-rc.3
- @rocket.chat/instance-status@0.0.28-rc.3

## 0.2.4-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.2
- @rocket.chat/rest-typings@6.6.0-rc.2
- @rocket.chat/core-services@0.3.4-rc.2
- @rocket.chat/model-typings@0.3.0-rc.2
- @rocket.chat/ui-contexts@4.0.0-rc.2
- @rocket.chat/models@0.0.28-rc.2
- @rocket.chat/instance-status@0.0.28-rc.2

## 0.2.4-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.1
- @rocket.chat/rest-typings@6.6.0-rc.1
- @rocket.chat/core-services@0.3.4-rc.1
- @rocket.chat/model-typings@0.3.0-rc.1
- @rocket.chat/ui-contexts@4.0.0-rc.1
- @rocket.chat/models@0.0.28-rc.1
- @rocket.chat/instance-status@0.0.28-rc.1

## 0.2.4-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- 9a6e9b4e28: Fixed an issue that caused login buttons to not be reactively removed from the login page when the related authentication service was disabled by an admin.
- Updated dependencies [b223cbde14]
- Updated dependencies [b2b0035162]
- Updated dependencies [dbb08ef948]
- Updated dependencies [fae558bd5d]
- Updated dependencies [748e57984d]
- Updated dependencies [7c6198f49f]
- Updated dependencies [9a6e9b4e28]
- Updated dependencies [fdd9852079]
- Updated dependencies [2260c04ec6]
- Updated dependencies [c8ab6583dc]
- Updated dependencies [e7d3cdeef0]
- Updated dependencies [b4b2cd20a8]
  - @rocket.chat/instance-status@0.0.28-rc.0
  - @rocket.chat/core-services@0.3.4-rc.0
  - @rocket.chat/model-typings@0.3.0-rc.0
  - @rocket.chat/core-typings@6.6.0-rc.0
  - @rocket.chat/rest-typings@6.6.0-rc.0
  - @rocket.chat/ui-contexts@4.0.0-rc.0
  - @rocket.chat/logger@0.0.2-rc.0
  - @rocket.chat/models@0.0.28-rc.0

## 0.2.3

### Patch Changes

- @rocket.chat/core-typings@6.5.3
- @rocket.chat/rest-typings@6.5.3
- @rocket.chat/core-services@0.3.3
- @rocket.chat/model-typings@0.2.3
- @rocket.chat/ui-contexts@3.0.3
- @rocket.chat/models@0.0.27
- @rocket.chat/instance-status@0.0.27

## 0.2.2

### Patch Changes

- @rocket.chat/core-typings@6.5.2
- @rocket.chat/rest-typings@6.5.2
- @rocket.chat/core-services@0.3.2
- @rocket.chat/model-typings@0.2.2
- @rocket.chat/ui-contexts@3.0.2
- @rocket.chat/models@0.0.26
- @rocket.chat/instance-status@0.0.26

## 0.2.1

### Patch Changes

- Updated dependencies [c2b224fd82]
- Updated dependencies [c2b224fd82]
  - @rocket.chat/rest-typings@6.5.1
  - @rocket.chat/core-typings@6.5.1
  - @rocket.chat/core-services@0.3.1
  - @rocket.chat/ui-contexts@3.0.1
  - @rocket.chat/model-typings@0.2.1
  - @rocket.chat/models@0.0.25
  - @rocket.chat/instance-status@0.0.25

## 0.2.0

### Minor Changes

- 5f81a0f3cb: Implemented the License library, it is used to handle the functionality like expiration date, modules, limits, etc.
  Also added a version v3 of the license, which contains an extended list of features.
  v2 is still supported, since we convert it to v3 on the fly.

### Patch Changes

- Updated dependencies [7da1edf866]
- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [223dce18a3]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [a98f3ff303]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/ui-contexts@3.0.0
  - @rocket.chat/core-typings@6.5.0
  - @rocket.chat/model-typings@0.2.0
  - @rocket.chat/core-services@0.3.0
  - @rocket.chat/rest-typings@6.5.0
  - @rocket.chat/models@0.0.24
  - @rocket.chat/instance-status@0.0.24

## 0.2.0-rc.19

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.19
- @rocket.chat/rest-typings@6.5.0-rc.19
- @rocket.chat/core-services@0.3.0-rc.19
- @rocket.chat/model-typings@0.2.0-rc.19
- @rocket.chat/ui-contexts@3.0.0-rc.19
- @rocket.chat/models@0.0.24-rc.12
- @rocket.chat/instance-status@0.0.24-rc.12

## 0.2.0-rc.18

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.18
- @rocket.chat/rest-typings@6.5.0-rc.18
- @rocket.chat/core-services@0.3.0-rc.18
- @rocket.chat/model-typings@0.2.0-rc.18
- @rocket.chat/ui-contexts@3.0.0-rc.18
- @rocket.chat/models@0.0.24-rc.11
- @rocket.chat/instance-status@0.0.24-rc.11

## 0.2.0-rc.17

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.17
- @rocket.chat/rest-typings@6.5.0-rc.17
- @rocket.chat/core-services@0.3.0-rc.17
- @rocket.chat/model-typings@0.2.0-rc.17
- @rocket.chat/ui-contexts@3.0.0-rc.17
- @rocket.chat/models@0.0.24-rc.10
- @rocket.chat/instance-status@0.0.24-rc.10

## 0.2.0-rc.16

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.16
- @rocket.chat/rest-typings@6.5.0-rc.16
- @rocket.chat/core-services@0.3.0-rc.16
- @rocket.chat/model-typings@0.2.0-rc.16
- @rocket.chat/ui-contexts@3.0.0-rc.16
- @rocket.chat/models@0.0.24-rc.9
- @rocket.chat/instance-status@0.0.24-rc.9

## 0.2.0-rc.15

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.15
- @rocket.chat/rest-typings@6.5.0-rc.15
- @rocket.chat/core-services@0.3.0-rc.15
- @rocket.chat/model-typings@0.2.0-rc.15
- @rocket.chat/ui-contexts@3.0.0-rc.15
- @rocket.chat/models@0.0.24-rc.8
- @rocket.chat/instance-status@0.0.24-rc.8

## 0.2.0-rc.14

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.14
- @rocket.chat/rest-typings@6.5.0-rc.14
- @rocket.chat/core-services@0.3.0-rc.14
- @rocket.chat/model-typings@0.2.0-rc.14
- @rocket.chat/ui-contexts@3.0.0-rc.14
- @rocket.chat/models@0.0.24-rc.7
- @rocket.chat/instance-status@0.0.24-rc.7

## 0.2.0-rc.13

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.13
- @rocket.chat/rest-typings@6.5.0-rc.13
- @rocket.chat/core-services@0.3.0-rc.13
- @rocket.chat/model-typings@0.2.0-rc.13
- @rocket.chat/ui-contexts@3.0.0-rc.13
- @rocket.chat/models@0.0.24-rc.6
- @rocket.chat/instance-status@0.0.24-rc.6

## 0.2.0-rc.12

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.12
- @rocket.chat/rest-typings@6.5.0-rc.12
- @rocket.chat/core-services@0.3.0-rc.12
- @rocket.chat/model-typings@0.2.0-rc.12
- @rocket.chat/ui-contexts@3.0.0-rc.12
- @rocket.chat/models@0.0.24-rc.5
- @rocket.chat/instance-status@0.0.24-rc.5

## 0.2.0-rc.11

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.11
- @rocket.chat/rest-typings@6.5.0-rc.11
- @rocket.chat/core-services@0.3.0-rc.11
- @rocket.chat/model-typings@0.2.0-rc.11
- @rocket.chat/ui-contexts@3.0.0-rc.11
- @rocket.chat/models@0.0.24-rc.4
- @rocket.chat/instance-status@0.0.24-rc.4

## 0.2.0-rc.10

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.10
- @rocket.chat/rest-typings@6.5.0-rc.10
- @rocket.chat/core-services@0.3.0-rc.10
- @rocket.chat/model-typings@0.2.0-rc.10
- @rocket.chat/ui-contexts@3.0.0-rc.10
- @rocket.chat/models@0.0.24-rc.3
- @rocket.chat/instance-status@0.0.24-rc.3

## 0.2.0-rc.9

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.9
- @rocket.chat/rest-typings@6.5.0-rc.9
- @rocket.chat/core-services@0.3.0-rc.9
- @rocket.chat/model-typings@0.2.0-rc.9
- @rocket.chat/ui-contexts@3.0.0-rc.9
- @rocket.chat/models@0.0.24-rc.2
- @rocket.chat/instance-status@0.0.24-rc.2

## 0.2.0-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.8
- @rocket.chat/rest-typings@6.5.0-rc.8
- @rocket.chat/core-services@0.3.0-rc.8
- @rocket.chat/model-typings@0.2.0-rc.8
- @rocket.chat/ui-contexts@3.0.0-rc.8
- @rocket.chat/models@0.0.24-rc.1
- @rocket.chat/instance-status@0.0.24-rc.1

## 0.2.0-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.7
- @rocket.chat/rest-typings@6.5.0-rc.7
- @rocket.chat/core-services@0.3.0-rc.7
- @rocket.chat/model-typings@0.2.0-rc.7
- @rocket.chat/ui-contexts@3.0.0-rc.7
- @rocket.chat/models@0.0.21-rc.7
- @rocket.chat/instance-status@0.0.21-rc.7

## 0.2.0-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.6
- @rocket.chat/rest-typings@6.5.0-rc.6
- @rocket.chat/core-services@0.3.0-rc.6
- @rocket.chat/model-typings@0.2.0-rc.6
- @rocket.chat/ui-contexts@3.0.0-rc.6
- @rocket.chat/models@0.0.21-rc.6
- @rocket.chat/instance-status@0.0.21-rc.6

## 0.2.0-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.5
- @rocket.chat/rest-typings@6.5.0-rc.5
- @rocket.chat/core-services@0.3.0-rc.5
- @rocket.chat/model-typings@0.2.0-rc.5
- @rocket.chat/ui-contexts@3.0.0-rc.5
- @rocket.chat/models@0.0.21-rc.5
- @rocket.chat/instance-status@0.0.21-rc.5

## 0.2.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.4
- @rocket.chat/rest-typings@6.5.0-rc.4
- @rocket.chat/core-services@0.3.0-rc.4
- @rocket.chat/model-typings@0.2.0-rc.4
- @rocket.chat/ui-contexts@3.0.0-rc.4
- @rocket.chat/models@0.0.21-rc.4
- @rocket.chat/instance-status@0.0.21-rc.4

## 0.2.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.3
- @rocket.chat/rest-typings@6.5.0-rc.3
- @rocket.chat/core-services@0.3.0-rc.3
- @rocket.chat/model-typings@0.2.0-rc.3
- @rocket.chat/ui-contexts@3.0.0-rc.3
- @rocket.chat/models@0.0.21-rc.3
- @rocket.chat/instance-status@0.0.21-rc.3

## 0.2.0-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.2
- @rocket.chat/rest-typings@6.5.0-rc.2
- @rocket.chat/core-services@0.3.0-rc.2
- @rocket.chat/model-typings@0.2.0-rc.2
- @rocket.chat/ui-contexts@3.0.0-rc.2
- @rocket.chat/models@0.0.21-rc.2
- @rocket.chat/instance-status@0.0.21-rc.2

## 0.2.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.1
- @rocket.chat/rest-typings@6.5.0-rc.1
- @rocket.chat/core-services@0.3.0-rc.1
- @rocket.chat/model-typings@0.2.0-rc.1
- @rocket.chat/ui-contexts@3.0.0-rc.1
- @rocket.chat/models@0.0.21-rc.1
- @rocket.chat/instance-status@0.0.21-rc.1

## 0.2.0-rc.0

### Minor Changes

- 5f81a0f3cb: Implemented the License library, it is used to handle the functionality like expiration date, modules, limits, etc.
  Also added a version v3 of the license, which contains an extended list of features.
  v2 is still supported, since we convert it to v3 on the fly.

### Patch Changes

- Updated dependencies [7da1edf866]
- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [223dce18a3]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [a98f3ff303]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/ui-contexts@3.0.0-rc.0
  - @rocket.chat/core-typings@6.5.0-rc.0
  - @rocket.chat/model-typings@0.2.0-rc.0
  - @rocket.chat/core-services@0.3.0-rc.0
  - @rocket.chat/rest-typings@6.5.0-rc.0
  - @rocket.chat/models@0.0.21-rc.0
  - @rocket.chat/instance-status@0.0.21-rc.0

## 0.1.17

### Patch Changes

- @rocket.chat/core-typings@6.4.8
- @rocket.chat/rest-typings@6.4.8
- @rocket.chat/core-services@0.2.8
- @rocket.chat/model-typings@0.1.8
- @rocket.chat/ui-contexts@2.0.8
- @rocket.chat/models@0.0.23
- @rocket.chat/instance-status@0.0.23

## 0.1.16

### Patch Changes

- @rocket.chat/core-typings@6.4.7
- @rocket.chat/rest-typings@6.4.7
- @rocket.chat/core-services@0.2.7
- @rocket.chat/model-typings@0.1.7
- @rocket.chat/ui-contexts@2.0.7
- @rocket.chat/models@0.0.22
- @rocket.chat/instance-status@0.0.22

## 0.1.15

### Patch Changes

- @rocket.chat/core-typings@6.4.6
- @rocket.chat/rest-typings@6.4.6
- @rocket.chat/core-services@0.2.6
- @rocket.chat/model-typings@0.1.6
- @rocket.chat/ui-contexts@2.0.6
- @rocket.chat/models@0.0.21
- @rocket.chat/instance-status@0.0.21

## 0.1.14

### Patch Changes

- @rocket.chat/core-typings@6.4.5
- @rocket.chat/rest-typings@6.4.5
- @rocket.chat/core-services@0.2.5
- @rocket.chat/model-typings@0.1.5
- @rocket.chat/ui-contexts@2.0.5
- @rocket.chat/models@0.0.20
- @rocket.chat/instance-status@0.0.20

## 0.1.13

### Patch Changes

- @rocket.chat/core-typings@6.4.4
- @rocket.chat/rest-typings@6.4.4
- @rocket.chat/core-services@0.2.4
- @rocket.chat/model-typings@0.1.4
- @rocket.chat/ui-contexts@2.0.4
- @rocket.chat/models@0.0.19
- @rocket.chat/instance-status@0.0.19

## 0.1.12

### Patch Changes

- @rocket.chat/core-typings@6.4.3
- @rocket.chat/rest-typings@6.4.3
- @rocket.chat/core-services@0.2.3
- @rocket.chat/model-typings@0.1.3
- @rocket.chat/ui-contexts@2.0.3
- @rocket.chat/models@0.0.18
- @rocket.chat/instance-status@0.0.18

## 0.1.11

### Patch Changes

- @rocket.chat/core-typings@6.4.2
- @rocket.chat/rest-typings@6.4.2
- @rocket.chat/core-services@0.2.2
- @rocket.chat/model-typings@0.1.2
- @rocket.chat/ui-contexts@2.0.2
- @rocket.chat/models@0.0.17
- @rocket.chat/instance-status@0.0.17

## 0.1.10

### Patch Changes

- @rocket.chat/core-typings@6.4.1
- @rocket.chat/rest-typings@6.4.1
- @rocket.chat/core-services@0.2.1
- @rocket.chat/model-typings@0.1.1
- @rocket.chat/ui-contexts@2.0.1
- @rocket.chat/models@0.0.16
- @rocket.chat/instance-status@0.0.16

## 0.1.9

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [8a59855fcf]
- Updated dependencies [5cee21468e]
- Updated dependencies [2db32f0d4a]
- Updated dependencies [982ef6f459]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [19aec23cda]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [aaefe865a7]
- Updated dependencies [074db3b419]
- Updated dependencies [357a3a50fa]
- Updated dependencies [f556518fa1]
- Updated dependencies [ead7c7bef2]
- Updated dependencies [1041d4d361]
- Updated dependencies [61128364d6]
- Updated dependencies [9496f1eb97]
- Updated dependencies [d45365436e]
- Updated dependencies [b8f3d5014f]
- Updated dependencies [93d4912e17]
  - @rocket.chat/core-typings@6.4.0
  - @rocket.chat/rest-typings@6.4.0
  - @rocket.chat/model-typings@0.1.0
  - @rocket.chat/core-services@0.2.0
  - @rocket.chat/ui-contexts@2.0.0
  - @rocket.chat/models@0.0.15
  - @rocket.chat/instance-status@0.0.15

## 0.1.9-rc.5

### Patch Changes

- Updated dependencies [1041d4d361]
  - @rocket.chat/core-typings@6.4.0-rc.5
  - @rocket.chat/rest-typings@6.4.0-rc.5
  - @rocket.chat/core-services@0.2.0-rc.5
  - @rocket.chat/model-typings@0.1.0-rc.5
  - @rocket.chat/ui-contexts@2.0.0-rc.5
  - @rocket.chat/models@0.0.15-rc.5
  - @rocket.chat/instance-status@0.0.15-rc.5

## 0.1.8-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.4
- @rocket.chat/rest-typings@6.4.0-rc.4
- @rocket.chat/core-services@0.2.0-rc.4
- @rocket.chat/model-typings@0.1.0-rc.4
- @rocket.chat/ui-contexts@2.0.0-rc.4
- @rocket.chat/models@0.0.14-rc.4
- @rocket.chat/instance-status@0.0.14-rc.4

## 0.1.8-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.3
- @rocket.chat/rest-typings@6.4.0-rc.3
- @rocket.chat/core-services@0.2.0-rc.3
- @rocket.chat/model-typings@0.1.0-rc.3
- @rocket.chat/ui-contexts@2.0.0-rc.3
- @rocket.chat/models@0.0.13-rc.3
- @rocket.chat/instance-status@0.0.13-rc.3

## 0.1.8-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.2
- @rocket.chat/rest-typings@6.4.0-rc.2
- @rocket.chat/core-services@0.2.0-rc.2
- @rocket.chat/model-typings@0.1.0-rc.2
- @rocket.chat/ui-contexts@2.0.0-rc.2
- @rocket.chat/models@0.0.13-rc.2
- @rocket.chat/instance-status@0.0.13-rc.2

## 0.1.8-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.1
- @rocket.chat/rest-typings@6.4.0-rc.1
- @rocket.chat/core-services@0.2.0-rc.1
- @rocket.chat/model-typings@0.1.0-rc.1
- @rocket.chat/ui-contexts@2.0.0-rc.1
- @rocket.chat/models@0.0.11-rc.1
- @rocket.chat/instance-status@0.0.11-rc.1

## 0.1.8-rc.0

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [8a59855fcf]
- Updated dependencies [5cee21468e]
- Updated dependencies [2db32f0d4a]
- Updated dependencies [982ef6f459]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [19aec23cda]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [aaefe865a7]
- Updated dependencies [074db3b419]
- Updated dependencies [357a3a50fa]
- Updated dependencies [f556518fa1]
- Updated dependencies [ead7c7bef2]
- Updated dependencies [61128364d6]
- Updated dependencies [9496f1eb97]
- Updated dependencies [d45365436e]
- Updated dependencies [b8f3d5014f]
- Updated dependencies [93d4912e17]
  - @rocket.chat/core-typings@6.4.0-rc.0
  - @rocket.chat/rest-typings@6.4.0-rc.0
  - @rocket.chat/model-typings@0.1.0-rc.0
  - @rocket.chat/core-services@0.2.0-rc.0
  - @rocket.chat/ui-contexts@2.0.0-rc.0
  - @rocket.chat/models@0.0.11-rc.0
  - @rocket.chat/instance-status@0.0.11-rc.0

## 0.1.7

### Patch Changes

- @rocket.chat/core-typings@6.3.7
- @rocket.chat/rest-typings@6.3.7
- @rocket.chat/core-services@0.1.7
- @rocket.chat/model-typings@0.0.13
- @rocket.chat/ui-contexts@1.0.7
- @rocket.chat/models@0.0.13
- @rocket.chat/instance-status@0.0.13

## 0.1.6

### Patch Changes

- @rocket.chat/core-typings@6.3.6
- @rocket.chat/rest-typings@6.3.6
- @rocket.chat/core-services@0.1.6
- @rocket.chat/model-typings@0.0.12
- @rocket.chat/ui-contexts@1.0.6
- @rocket.chat/models@0.0.12
- @rocket.chat/instance-status@0.0.12

## 0.1.5

### Patch Changes

- Updated dependencies [92d25b9c7a]
  - @rocket.chat/model-typings@0.0.11
  - @rocket.chat/models@0.0.11
  - @rocket.chat/core-services@0.1.5
  - @rocket.chat/instance-status@0.0.11
  - @rocket.chat/core-typings@6.3.5
  - @rocket.chat/rest-typings@6.3.5
  - @rocket.chat/ui-contexts@1.0.5

## 0.1.4

### Patch Changes

- Updated dependencies [8a7d5d3898]
  - @rocket.chat/model-typings@0.0.10
  - @rocket.chat/models@0.0.10
  - @rocket.chat/core-services@0.1.4
  - @rocket.chat/instance-status@0.0.10
  - @rocket.chat/core-typings@6.3.4
  - @rocket.chat/rest-typings@6.3.4
  - @rocket.chat/ui-contexts@1.0.4

## 0.1.3

### Patch Changes

- @rocket.chat/core-typings@6.3.3
- @rocket.chat/rest-typings@6.3.3
- @rocket.chat/core-services@0.1.3
- @rocket.chat/model-typings@0.0.9
- @rocket.chat/ui-contexts@1.0.3
- @rocket.chat/models@0.0.9
- @rocket.chat/instance-status@0.0.9

## 0.1.2

### Patch Changes

- @rocket.chat/core-typings@6.3.2
- @rocket.chat/rest-typings@6.3.2
- @rocket.chat/core-services@0.1.2
- @rocket.chat/model-typings@0.0.8
- @rocket.chat/ui-contexts@1.0.2
- @rocket.chat/models@0.0.8
- @rocket.chat/instance-status@0.0.8

## 0.1.1

### Patch Changes

- @rocket.chat/core-typings@6.3.1
- @rocket.chat/rest-typings@6.3.1
- @rocket.chat/core-services@0.1.1
- @rocket.chat/model-typings@0.0.7
- @rocket.chat/ui-contexts@1.0.1
- @rocket.chat/models@0.0.7
- @rocket.chat/instance-status@0.0.7

## 0.1.0

### Minor Changes

- 2302a40213: Provide more metrics for microservices:

  - GC time
  - Event loop lag

### Patch Changes

- Updated dependencies [7832a40a6d]
- Updated dependencies [e14ec50816]
- Updated dependencies [74aa677088]
- Updated dependencies [e006013e5f]
- Updated dependencies [e846d873b7]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [eecd9fc99a]
- Updated dependencies [ee5993625b]
- Updated dependencies [6a474ff952]
- Updated dependencies [9da856cc67]
- Updated dependencies [f76d514341]
- Updated dependencies [0f0b8e17bf]
- Updated dependencies [5e429d9c78]
- Updated dependencies [c31f93ed96]
- Updated dependencies [f379336951]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [916c0dcaf2]
- Updated dependencies [12d97e16c2]
- Updated dependencies [0645f42e12]
- Updated dependencies [48ac55f4ea]
- Updated dependencies [94477bd9f8]
- Updated dependencies [16dca466ea]
  - @rocket.chat/model-typings@0.0.6
  - @rocket.chat/core-typings@6.3.0
  - @rocket.chat/rest-typings@6.3.0
  - @rocket.chat/ui-contexts@1.0.0
  - @rocket.chat/core-services@0.1.0
  - @rocket.chat/models@0.0.6
  - @rocket.chat/instance-status@0.0.6

## 0.1.0-rc.10

### Minor Changes

- 2302a40213: Provide more metrics for microservices:

  - GC time
  - Event loop lag

### Patch Changes

- Updated dependencies [f379336951]
  - @rocket.chat/core-services@0.1.0-rc.10
  - @rocket.chat/ui-contexts@1.0.0-rc.10
  - @rocket.chat/core-typings@6.3.0-rc.10
  - @rocket.chat/rest-typings@6.3.0-rc.10
  - @rocket.chat/model-typings@0.0.6-rc.10
  - @rocket.chat/models@0.0.6-rc.10
  - @rocket.chat/instance-status@0.0.6-rc.10

## 0.0.6-rc.9

### Patch Changes

- Updated dependencies [48ac55f4ea]
  - @rocket.chat/core-services@0.1.0-rc.9
  - @rocket.chat/core-typings@6.3.0-rc.9
  - @rocket.chat/rest-typings@6.3.0-rc.9
  - @rocket.chat/model-typings@0.0.6-rc.9
  - @rocket.chat/ui-contexts@1.0.0-rc.9
  - @rocket.chat/models@0.0.6-rc.9
  - @rocket.chat/instance-status@0.0.6-rc.9

## 0.0.6-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.8
- @rocket.chat/rest-typings@6.3.0-rc.8
- @rocket.chat/core-services@0.1.0-rc.8
- @rocket.chat/model-typings@0.0.6-rc.8
- @rocket.chat/ui-contexts@1.0.0-rc.8
- @rocket.chat/models@0.0.6-rc.8
- @rocket.chat/instance-status@0.0.6-rc.8

## 0.0.6-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.7
- @rocket.chat/rest-typings@6.3.0-rc.7
- @rocket.chat/core-services@0.1.0-rc.7
- @rocket.chat/model-typings@0.0.6-rc.7
- @rocket.chat/ui-contexts@1.0.0-rc.7
- @rocket.chat/models@0.0.6-rc.7
- @rocket.chat/instance-status@0.0.6-rc.7

## 0.0.6-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.6
- @rocket.chat/rest-typings@6.3.0-rc.6
- @rocket.chat/core-services@0.1.0-rc.6
- @rocket.chat/model-typings@0.0.6-rc.6
- @rocket.chat/ui-contexts@1.0.0-rc.6
- @rocket.chat/models@0.0.6-rc.6
- @rocket.chat/instance-status@0.0.6-rc.6

## 0.0.6-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.5
- @rocket.chat/rest-typings@6.3.0-rc.5
- @rocket.chat/core-services@0.1.0-rc.5
- @rocket.chat/model-typings@0.0.6-rc.5
- @rocket.chat/ui-contexts@1.0.0-rc.5
- @rocket.chat/models@0.0.6-rc.5
- @rocket.chat/instance-status@0.0.6-rc.5

## 0.0.6-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.4
- @rocket.chat/rest-typings@6.3.0-rc.4
- @rocket.chat/core-services@0.1.0-rc.4
- @rocket.chat/model-typings@0.0.6-rc.4
- @rocket.chat/ui-contexts@1.0.0-rc.4
- @rocket.chat/models@0.0.6-rc.4
- @rocket.chat/instance-status@0.0.6-rc.4

## 0.0.6-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.3
- @rocket.chat/rest-typings@6.3.0-rc.3
- @rocket.chat/core-services@0.1.0-rc.3
- @rocket.chat/model-typings@0.0.6-rc.3
- @rocket.chat/ui-contexts@1.0.0-rc.3
- @rocket.chat/models@0.0.6-rc.3
- @rocket.chat/instance-status@0.0.6-rc.3

## 0.0.6-rc.2

### Patch Changes

- Updated dependencies [f76d514341]
  - @rocket.chat/rest-typings@6.3.0-rc.2
  - @rocket.chat/ui-contexts@1.0.0-rc.2
  - @rocket.chat/core-services@0.1.0-rc.2
  - @rocket.chat/core-typings@6.3.0-rc.2
  - @rocket.chat/model-typings@0.0.6-rc.2
  - @rocket.chat/models@0.0.6-rc.2
  - @rocket.chat/instance-status@0.0.6-rc.2

## 0.0.6-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.1
- @rocket.chat/rest-typings@6.3.0-rc.1
- @rocket.chat/core-services@0.1.0-rc.1
- @rocket.chat/model-typings@0.0.6-rc.1
- @rocket.chat/ui-contexts@1.0.0-rc.1
- @rocket.chat/models@0.0.6-rc.1
- @rocket.chat/instance-status@0.0.6-rc.1

## 0.0.5

### Patch Changes

- @rocket.chat/core-typings@6.2.10
- @rocket.chat/rest-typings@6.2.10
- @rocket.chat/core-services@0.0.5
- @rocket.chat/model-typings@0.0.5
- @rocket.chat/models@0.0.5
- @rocket.chat/instance-status@0.0.5

## 0.0.4

## 0.0.3-rc.0

### Patch Changes

- Updated dependencies [7832a40a6d]
- Updated dependencies [e14ec50816]
- Updated dependencies [74aa677088]
- Updated dependencies [e006013e5f]
- Updated dependencies [e846d873b7]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [eecd9fc99a]
- Updated dependencies [ee5993625b]
- Updated dependencies [6a474ff952]
- Updated dependencies [9da856cc67]
- Updated dependencies [0f0b8e17bf]
- Updated dependencies [5e429d9c78]
- Updated dependencies [c31f93ed96]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [916c0dcaf2]
- Updated dependencies [12d97e16c2]
- Updated dependencies [0645f42e12]
- Updated dependencies [94477bd9f8]
- Updated dependencies [16dca466ea]
  - @rocket.chat/model-typings@0.0.3-rc.0
  - @rocket.chat/core-typings@6.3.0-rc.0
  - @rocket.chat/rest-typings@6.3.0-rc.0
  - @rocket.chat/ui-contexts@1.0.0-rc.0
  - @rocket.chat/core-services@0.1.0-rc.0
  - @rocket.chat/models@0.0.3-rc.0
  - @rocket.chat/instance-status@0.0.3-rc.0

## 0.0.2

### Patch Changes

- Updated dependencies []:
  - @rocket.chat/core-typings@6.2.6
  - @rocket.chat/rest-typings@6.2.6
  - @rocket.chat/core-services@0.0.2
  - @rocket.chat/model-typings@0.0.2
  - @rocket.chat/models@0.0.2
  - @rocket.chat/instance-status@0.0.2
