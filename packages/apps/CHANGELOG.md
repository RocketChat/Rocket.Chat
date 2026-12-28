# @rocket.chat/apps

## 0.12.1-rc.0

### Patch Changes

- ([#44320](https://github.com/RocketChat/Rocket.Chat/pull/44320)) Stops app logs from storing conversation content the app never logged itself: the entries the apps runtime adds for each call now record which method, endpoint or slash command ran and whether it failed, but no longer the message an event handler returned, the arguments typed into a slash command, or the body of a request to an app endpoint.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 5ce096236dc797e68367d426f381c7ed44a64d5d, 2827cd1eaffbb599345eb6c86221e23426aa9feb, 252b9da97dfcb86847cfc89979082fa1859cd4aa, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 58815c925c28e14d63c570151e12472053ac8339, 65872262bb2e868a9bdfe522d01e6774b4cca308, 10f0d269e6706274a21650d21cddbaad822c44b6, 245ac5d154089859e2b1e890b10e2a07a3e007ff, 0d2f4e862843560b353490231c33fe800e1cd711, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, ba1d9c409e0cdbcf538b7cc58ccf973ea3b0bbf9, 21c641fc23169830ff923a19268b1d896208a46d]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/model-typings@3.2.0-rc.0
  - @rocket.chat/tools@0.6.1-rc.0
  - @rocket.chat/apps-engine@1.69.0

  </details>

## 0.12.0

### Minor Changes

- ([#43647](https://github.com/RocketChat/Rocket.Chat/pull/43647)) Lets apps upload a file into a thread with the new `threadId` field of `IUploadDescriptor`

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Adds `external_select` and `multi_external_select` UiKit elements. The options come from the app: as the user types, Rocket.Chat sends a `blockSuggestion` interaction and the app answers through the new `executeBlockSuggestionHandler` method with the options to show.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Renders more UiKit blocks in the Livechat widget (`callout`, `header`, `markdown`, `preview`, `table`, `video`, `context_actions` and `multi_static_select`) and lets visitors use app modals: the widget applies `modal.open`, `modal.push`, `modal.clear`, `modal.update`, `modal.close` and `errors` responses, and sends `viewSubmit` and `viewClosed`, which reach apps through the new `executeLivechatViewSubmitHandler` and `executeLivechatViewClosedHandler` methods.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Lets apps drive multi-step forms with UiKit modals. An app can push a modal on top of the current one (up to 3 stacked), close one or all of its modals, keep `private_metadata`, `callback_id` and `external_id` on a view, disable the submit button with `submit_disabled`, update a view by `external_id`, and drop stale updates through the view `hash`. `notifyOnClose` and `clearOnClose` are honored, and `viewClosed` now carries the `triggerId` so the app can open a modal in response.

### Patch Changes

- ([#43636](https://github.com/RocketChat/Rocket.Chat/pull/43636)) Fixes the video conference info modal failing with `[object Object]` instead of the actual reason when the app that provides the call is no longer registered.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Fixes UiKit elements that apps put in a section `accessory` or an `input` block's `element` without an `actionId`: they now get one generated, like the elements of an `actions` block, so their interactions reach the app with an id it can match.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Fixes the blocks that apps nest in UiKit `container` and `layout` blocks, in a `conditional` block's `render` or in a `data_table` action cell: they and their elements now get an `appId`, `blockId` and `actionId` generated like those of top-level blocks.

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 38bba63905a0f2d56bdd4e2f8dae8e9eed8e5c96, 370295b5a1d4c81b56505c5c8136f6624eecb6f6, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, e6ba4ca30f3b4352101f0aa35960c1d106363a55, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/model-typings@3.1.0
  - @rocket.chat/apps-engine@1.69.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/tools@0.6.0
  - @rocket.chat/logger@1.0.3

  </details>

## 0.12.0-rc.0

### Minor Changes

- ([#43647](https://github.com/RocketChat/Rocket.Chat/pull/43647)) Lets apps upload a file into a thread with the new `threadId` field of `IUploadDescriptor`

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Adds `external_select` and `multi_external_select` UiKit elements. The options come from the app: as the user types, Rocket.Chat sends a `blockSuggestion` interaction and the app answers through the new `executeBlockSuggestionHandler` method with the options to show.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Renders more UiKit blocks in the Livechat widget (`callout`, `header`, `markdown`, `preview`, `table`, `video`, `context_actions` and `multi_static_select`) and lets visitors use app modals: the widget applies `modal.open`, `modal.push`, `modal.clear`, `modal.update`, `modal.close` and `errors` responses, and sends `viewSubmit` and `viewClosed`, which reach apps through the new `executeLivechatViewSubmitHandler` and `executeLivechatViewClosedHandler` methods.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Lets apps drive multi-step forms with UiKit modals. An app can push a modal on top of the current one (up to 3 stacked), close one or all of its modals, keep `private_metadata`, `callback_id` and `external_id` on a view, disable the submit button with `submit_disabled`, update a view by `external_id`, and drop stale updates through the view `hash`. `notifyOnClose` and `clearOnClose` are honored, and `viewClosed` now carries the `triggerId` so the app can open a modal in response.

### Patch Changes

- ([#43636](https://github.com/RocketChat/Rocket.Chat/pull/43636)) Fixes the video conference info modal failing with `[object Object]` instead of the actual reason when the app that provides the call is no longer registered.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Fixes UiKit elements that apps put in a section `accessory` or an `input` block's `element` without an `actionId`: they now get one generated, like the elements of an `actions` block, so their interactions reach the app with an id it can match.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Fixes the blocks that apps nest in UiKit `container` and `layout` blocks, in a `conditional` block's `render` or in a `data_table` action cell: they and their elements now get an `appId`, `blockId` and `actionId` generated like those of top-level blocks.

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 38bba63905a0f2d56bdd4e2f8dae8e9eed8e5c96, 370295b5a1d4c81b56505c5c8136f6624eecb6f6, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/model-typings@3.1.0-rc.0
  - @rocket.chat/apps-engine@1.69.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/tools@0.6.0-rc.0
  - @rocket.chat/logger@1.0.3-rc.0

  </details>

## 0.11.0

### Minor Changes

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows private rooms and teams to be created with ABAC attributes. **Create channel** and **Create team** get an **ABAC managed** option that walks the user through choosing attributes and previewing which members will be added, and `groups.create` and `teams.create` accept an `abacAttributes` map. This requires the new **Create ABAC-managed rooms** permission, granted to users by default, and every such room is recorded in the ABAC audit log.

  Users can only assign values they hold, or, with Virtru, values Virtru entitles them to. Members who do not qualify are not added and are listed in `skippedMembers`. While enforcement is on, new private channels and teams must be ABAC-managed and carry the workspace's required attributes.

  Adds `GET /v1/abac/attributes.listAssignable` and `POST /v1/abac/rooms.evaluateMembership`. Apps with room write access and the new `abac.write` permission can create attributed private rooms under the same rules, and the audit log names the app.

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 3dcddc61941c7896bc750220220cc7d5b72b9b46, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 8b00fa367d7be9793c31bf578eb1b6c99bf240e9, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 4c152661022d34bfbe9bf78811eac286a31c47a5, eaf5cedcce9f8e800415b4c49bce242f661462ea, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, bff76c34b21caddbc316d69b62fac858a73d7164, 01204df7088b1362f14438d99c44bc4f6d6e840e, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/model-typings@3.0.0
  - @rocket.chat/apps-engine@1.68.0
  - @rocket.chat/tools@0.5.0
  - @rocket.chat/logger@1.0.2

  </details>

## 0.11.0-rc.0

### Minor Changes

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows private rooms and teams to be created with ABAC attributes. **Create channel** and **Create team** get an **ABAC managed** option that walks the user through choosing attributes and previewing which members will be added, and `groups.create` and `teams.create` accept an `abacAttributes` map. This requires the new **Create ABAC-managed rooms** permission, granted to users by default, and every such room is recorded in the ABAC audit log.

  Users can only assign values they hold, or, with Virtru, values Virtru entitles them to. Members who do not qualify are not added and are listed in `skippedMembers`. While enforcement is on, new private channels and teams must be ABAC-managed and carry the workspace's required attributes.

  Adds `GET /v1/abac/attributes.listAssignable` and `POST /v1/abac/rooms.evaluateMembership`. Apps with room write access and the new `abac.write` permission can create attributed private rooms under the same rules, and the audit log names the app.

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, eaf5cedcce9f8e800415b4c49bce242f661462ea, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, 01204df7088b1362f14438d99c44bc4f6d6e840e, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/model-typings@3.0.0-rc.0
  - @rocket.chat/apps-engine@1.68.0-rc.0
  - @rocket.chat/tools@0.5.0-rc.0
  - @rocket.chat/logger@1.0.2-rc.0

  </details>

## 0.10.0

### Minor Changes

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Adds media call lifecycle events to the Apps-Engine: an app implementing the new `IMediaCallHandler` interface can now observe calls starting, being answered and ending, and can block a call or change the features it was requested with before it is created

- ([#42229](https://github.com/RocketChat/Rocket.Chat/pull/42229)) Adds a read-only call history accessor for apps. An app that declares the new `media-call.history` permission can read a user's call history through `read.getCallHistoryReader()`, which exposes `getById`, `getByCallId` and a paginated `search`.

### Patch Changes

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 356203b9ef1fe1dec13096d0f012e7a72770be0a, 7d7a5c403e175df889afe303c34b9154c4ad6d70, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/model-typings@2.6.0
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/apps-engine@1.67.0

  </details>

## 0.10.0-rc.0

### Minor Changes

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Adds media call lifecycle events to the Apps-Engine: an app implementing the new `IMediaCallHandler` interface can now observe calls starting, being answered and ending, and can block a call or change the features it was requested with before it is created

- ([#42229](https://github.com/RocketChat/Rocket.Chat/pull/42229)) Adds a read-only call history accessor for apps. An app that declares the new `media-call.history` permission can read a user's call history through `read.getCallHistoryReader()`, which exposes `getById`, `getByCallId` and a paginated `search`.

### Patch Changes

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 356203b9ef1fe1dec13096d0f012e7a72770be0a, 7d7a5c403e175df889afe303c34b9154c4ad6d70, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/model-typings@2.6.0-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/apps-engine@1.67.0-rc.0

  </details>

## 0.9.0

### Minor Changes

- ([#41474](https://github.com/RocketChat/Rocket.Chat/pull/41474)) Changes the default apps-engine runtime backend from `deno` to `node`. The previous behavior can be restored by setting the environment variable `APPS_ENGINE_RUNTIME_BACKEND='deno'`

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- <details><summary>Updated dependencies [126e446ca50ee6ae17abf0b31f4f1917c72e5a2f, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 8984df841e1ecc46198e073982adabc1f069c352, a9f3e6cd3f31eac17bec626287fcf815d802e9b9]:</summary>
  - @rocket.chat/apps-engine@1.66.0
  - @rocket.chat/model-typings@2.5.0
  - @rocket.chat/core-typings@8.8.0

  </details>

## 0.9.0-rc.0

### Minor Changes

- ([#41474](https://github.com/RocketChat/Rocket.Chat/pull/41474)) Changes the default apps-engine runtime backend from `deno` to `node`. The previous behavior can be restored by setting the environment variable `APPS_ENGINE_RUNTIME_BACKEND='deno'`

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- <details><summary>Updated dependencies [126e446ca50ee6ae17abf0b31f4f1917c72e5a2f, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 8984df841e1ecc46198e073982adabc1f069c352, a9f3e6cd3f31eac17bec626287fcf815d802e9b9]:</summary>
  - @rocket.chat/apps-engine@1.66.0-rc.0
  - @rocket.chat/model-typings@2.5.0-rc.0
  - @rocket.chat/core-typings@8.8.0-rc.0

  </details>

## 0.8.0

### Minor Changes

- ([#41019](https://github.com/RocketChat/Rocket.Chat/pull/41019)) Adds an alternative runtime runner for apps. It can be enabled via environment variable `APPS_ENGINE_RUNTIME_BACKEND='node'`

### Patch Changes

- ([#40947](https://github.com/RocketChat/Rocket.Chat/pull/40947) by [@dsaicharan072-cmyk](https://github.com/dsaicharan072-cmyk)) Fixes an issue that would cause apps to fail with 'Module not found' errors in some cases

- ([#41338](https://github.com/RocketChat/Rocket.Chat/pull/41338) by [@AlgoArtist06](https://github.com/AlgoArtist06)) Fixes app startup failing with EACCES errors in docker deployments running with specified UIDs

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 4186deb7febee0aa653bb48b27022afa36529b21, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 6041285601ce6f9586f85cff72fb167642893245]:</summary>
  - @rocket.chat/model-typings@2.4.0
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/apps-engine@1.65.1

  </details>

## 0.8.0-rc.0

### Minor Changes

- ([#41019](https://github.com/RocketChat/Rocket.Chat/pull/41019)) Adds an alternative runtime runner for apps. It can be enabled via environment variable `APPS_ENGINE_RUNTIME_BACKEND='node'`

### Patch Changes

- ([#40947](https://github.com/RocketChat/Rocket.Chat/pull/40947) by [@dsaicharan072-cmyk](https://github.com/dsaicharan072-cmyk)) Fixes an issue that would cause apps to fail with 'Module not found' errors in some cases

- ([#41338](https://github.com/RocketChat/Rocket.Chat/pull/41338) by [@AlgoArtist06](https://github.com/AlgoArtist06)) Fixes app startup failing with EACCES errors in docker deployments running with specified UIDs

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 4186deb7febee0aa653bb48b27022afa36529b21, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 6041285601ce6f9586f85cff72fb167642893245]:</summary>
  - @rocket.chat/model-typings@2.4.0-rc.0
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/apps-engine@1.64.1-rc.0

  </details>

## 0.7.1

### Patch Changes

- ([#40763](https://github.com/RocketChat/Rocket.Chat/pull/40763)) Replaces {} with Object.create(null) to ensure defense-in-depth against prototype pollution

- ([#41009](https://github.com/RocketChat/Rocket.Chat/pull/41009)) Fixes an issue where an app's bot user presence was incorrectly shown as Offline after updating it.

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, 7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53, 9ab1cf6e088cc099f4fc2ba9460ce5dd41bd1dc2]:</summary>
  - @rocket.chat/model-typings@2.3.1
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/apps-engine@1.64.0

  </details>

## 0.7.1-rc.0

### Patch Changes

- ([#40763](https://github.com/RocketChat/Rocket.Chat/pull/40763)) Replaces {} with Object.create(null) to ensure defense-in-depth against prototype pollution

- ([#41009](https://github.com/RocketChat/Rocket.Chat/pull/41009)) Fixes an issue where an app's bot user presence was incorrectly shown as Offline after updating it.

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, 7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53, 9ab1cf6e088cc099f4fc2ba9460ce5dd41bd1dc2]:</summary>
  - @rocket.chat/model-typings@2.3.1-rc.0
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/apps-engine@1.64.0-rc.0

  </details>

## 0.7.0

### Minor Changes

- ([#40463](https://github.com/RocketChat/Rocket.Chat/pull/40463)) Allows apps with the right permission to read room's ABAC attributes.

- ([#40343](https://github.com/RocketChat/Rocket.Chat/pull/40343)) Receives the migration of internal files from @rocket.chat/apps-engine

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 2a927fa1362c9d4bb04bb8e26f23a6e3753d9cea, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, f392d5cc8d956c199f557dcd6beb52094232499d, 2198d9ea565b06f92e3dec29891890086f62f9df, 12897e25d0dc25b7373f5264d38f38a5a7444257]:</summary>
  - @rocket.chat/model-typings@2.3.0
  - @rocket.chat/apps-engine@1.63.0
  - @rocket.chat/core-typings@8.5.0

  </details>

## 0.7.0-rc.0

### Minor Changes

- ([#40463](https://github.com/RocketChat/Rocket.Chat/pull/40463)) Allows apps with the right permission to read room's ABAC attributes.

- ([#40343](https://github.com/RocketChat/Rocket.Chat/pull/40343)) Receives the migration of internal files from @rocket.chat/apps-engine

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 2a927fa1362c9d4bb04bb8e26f23a6e3753d9cea, ae9f740d6af20557eac61b4af902c868b4132b49, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, f392d5cc8d956c199f557dcd6beb52094232499d, 2198d9ea565b06f92e3dec29891890086f62f9df, 12897e25d0dc25b7373f5264d38f38a5a7444257]:</summary>
  - @rocket.chat/model-typings@2.3.0-rc.0
  - @rocket.chat/apps-engine@1.63.0-rc.0
  - @rocket.chat/core-typings@8.5.0-rc.0

  </details>

## 0.6.9

### Patch Changes

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 5cff1f41d388b036c77a8f774f233b1921e9066e, e792aba7f56f1b2ece62951087591819995a1446, c544b805d1c03f8eae9d061cd48838206207a7c9, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/model-typings@2.2.0
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/apps-engine@1.62.0

  </details>

## 0.6.9-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/model-typings@2.2.0-rc.2

  </details>

## 0.6.9-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.1
  - @rocket.chat/model-typings@2.2.0-rc.1

  </details>

## 0.6.8

### Patch Changes

- <details><summary>Updated dependencies [356a6026dda4821a3e28752def7c8619ac860975]:</summary>
  - @rocket.chat/apps-engine@1.61.1
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/model-typings@2.1.4

  </details>

## 0.6.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/model-typings@2.1.3

  </details>

## 0.6.9-rc.0

### Patch Changes

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 5cff1f41d388b036c77a8f774f233b1921e9066e, e792aba7f56f1b2ece62951087591819995a1446, c544b805d1c03f8eae9d061cd48838206207a7c9, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/model-typings@2.2.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/apps-engine@1.62.0-rc.0

  </details>

## 0.6.6

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, 87f9262af4a543d52642a54e1ef546d509a79e23, 539659af22bc19880eda047dfc0b152472ccb65c, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/model-typings@2.1.2
  - @rocket.chat/apps-engine@1.61.0
  - @rocket.chat/core-typings@8.3.0

  </details>

## 0.6.6-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/model-typings@2.1.2-rc.4

  </details>

## 0.6.6-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/model-typings@2.1.2-rc.3

  </details>

## 0.6.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/model-typings@2.1.2-rc.2

  </details>

## 0.6.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/model-typings@2.1.2-rc.1

  </details>

## 0.6.6-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, 87f9262af4a543d52642a54e1ef546d509a79e23, 539659af22bc19880eda047dfc0b152472ccb65c, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/model-typings@2.1.2-rc.0
  - @rocket.chat/apps-engine@1.61.0-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0

  </details>

## 0.6.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/model-typings@2.1.1

  </details>

## 0.6.4

### Patch Changes

- <details><summary>Updated dependencies [bbc14893f10baa6d548274485d1a2470efccfd55, 11821455ea6a8c1cac2a43c433254864b8b2c5f8, d3758a7d57ab602745369ef9d2ccdbf9271cf305, 398fca05554d860a1202c7afd78912f1254257f5, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2]:</summary>
  - @rocket.chat/apps-engine@1.60.0
  - @rocket.chat/model-typings@2.1.0
  - @rocket.chat/core-typings@8.2.0

  </details>

## 0.6.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/model-typings@2.1.0-rc.2

  </details>

## 0.6.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/model-typings@2.1.0-rc.1

  </details>

## 0.6.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [bbc14893f10baa6d548274485d1a2470efccfd55, 11821455ea6a8c1cac2a43c433254864b8b2c5f8, d3758a7d57ab602745369ef9d2ccdbf9271cf305, 398fca05554d860a1202c7afd78912f1254257f5, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2]:</summary>
  - @rocket.chat/apps-engine@1.60.0-rc.0
  - @rocket.chat/model-typings@2.1.0-rc.0
  - @rocket.chat/core-typings@8.2.0-rc.0

  </details>

## 0.6.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/model-typings@2.0.3

  </details>

## 0.6.2

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, c547985fbb8e434f2cba0035840c1be21a2a2ddd, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/model-typings@2.0.2
  - @rocket.chat/core-typings@8.1.0
  - @rocket.chat/apps-engine@1.59.1

  </details>

## 0.6.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/model-typings@2.0.2-rc.2

  </details>

## 0.6.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.1
  - @rocket.chat/model-typings@2.0.1-rc.1

  </details>

## 0.6.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, c547985fbb8e434f2cba0035840c1be21a2a2ddd, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/model-typings@2.0.1-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.0
  - @rocket.chat/apps-engine@1.59.1-rc.0

  </details>

## 0.6.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.1
  - @rocket.chat/model-typings@2.0.1

  </details>

## 0.6.0

### Minor Changes

- ([#37719](https://github.com/RocketChat/Rocket.Chat/pull/37719)) Adds a new method to the Apps-Engine that allows apps to retrieve multiple rooms from database

### Patch Changes

- <details><summary>Updated dependencies [0ccb9692b434bc88b4bc5009d39e024c03f01b86, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 70872896b912004dc016297b6e875d873d81dc3a, ddc935727e9a7275813006d9dcaa7fe866610844, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, be80b724a636877294b5e5baa501d070941131dd]:</summary>
  - @rocket.chat/apps-engine@1.59.0
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/model-typings@2.0.0

  </details>

## 0.6.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/model-typings@2.0.0-rc.5

  </details>

## 0.6.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/model-typings@2.0.0-rc.4

  </details>

## 0.6.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.3
  - @rocket.chat/model-typings@2.0.0-rc.3

  </details>

## 0.6.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/model-typings@2.0.0-rc.2

  </details>

## 0.6.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/model-typings@2.0.0-rc.1

  </details>

## 0.6.0-rc.0

### Minor Changes

- ([#37719](https://github.com/RocketChat/Rocket.Chat/pull/37719)) Adds a new method to the Apps-Engine that allows apps to retrieve multiple rooms from database

### Patch Changes

- <details><summary>Updated dependencies [0ccb9692b434bc88b4bc5009d39e024c03f01b86, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 70872896b912004dc016297b6e875d873d81dc3a, ddc935727e9a7275813006d9dcaa7fe866610844, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, be80b724a636877294b5e5baa501d070941131dd]:</summary>
  - @rocket.chat/apps-engine@1.59.0-rc.0
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/model-typings@2.0.0-rc.0

  </details>

## 0.5.25

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/model-typings@1.9.2

  </details>

## 0.5.24

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/model-typings@1.9.1

  </details>

## 0.5.23

### Patch Changes

- <details><summary>Updated dependencies [5f075eabe1ed1292e3eda2bcca58b5323936dd13, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, ec22d9c102d48908bac33865b00abde4f4738ced, 64a4e8bbb70f28532d8967de6936e3bbe6603f8b, 65fbcbed9f64004b953dd9d4182b3fccb8147339, cd0f72faa58908349b7968a9288d289185d0c770, a05b8f72ca70dfed2959282c35518f78fbeb65cf, 7a7aad5cb1191c0eca61a22dadd620bd4f6c12a2]:</summary>
  - @rocket.chat/apps-engine@1.58.0
  - @rocket.chat/core-typings@7.13.0
  - @rocket.chat/model-typings@1.9.0

  </details>

## 0.5.23-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/model-typings@1.9.0-rc.2

  </details>

## 0.5.23-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/model-typings@1.9.0-rc.1
  </details>

## 0.5.23-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5f075eabe1ed1292e3eda2bcca58b5323936dd13, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, ec22d9c102d48908bac33865b00abde4f4738ced, 64a4e8bbb70f28532d8967de6936e3bbe6603f8b, 65fbcbed9f64004b953dd9d4182b3fccb8147339, cd0f72faa58908349b7968a9288d289185d0c770, a05b8f72ca70dfed2959282c35518f78fbeb65cf, 7a7aad5cb1191c0eca61a22dadd620bd4f6c12a2]:</summary>
  - @rocket.chat/apps-engine@1.58.0-rc.0
  - @rocket.chat/core-typings@7.13.0-rc.0
  - @rocket.chat/model-typings@1.9.0-rc.0

  </details>

## 0.5.22

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/model-typings@1.8.3

  </details>

## 0.5.21

### Patch Changes

- <details><summary>Updated dependencies [e6cc073a99e1aaa7936ef9b29e7bfa31dab86aa3]:</summary>
  - @rocket.chat/apps-engine@1.57.1
  - @rocket.chat/core-typings@7.12.1
  - @rocket.chat/model-typings@1.8.2

  </details>

## 0.5.20

### Patch Changes

- <details><summary>Updated dependencies [c253db3ece80da36fba7b79b3cbe64d705175d6d, f627e675076a49ebd2f7c80cee1c2a3e51cc22fc, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/apps-engine@1.57.0
  - @rocket.chat/core-typings@7.12.0
  - @rocket.chat/model-typings@1.8.1

  </details>

## 0.5.20-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/model-typings@1.8.1-rc.4

  </details>

## 0.5.20-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/model-typings@1.8.1-rc.3

  </details>

## 0.5.20-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/model-typings@1.8.1-rc.2

  </details>

## 0.5.20-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/model-typings@1.8.1-rc.1

  </details>

## 0.5.20-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c253db3ece80da36fba7b79b3cbe64d705175d6d, f627e675076a49ebd2f7c80cee1c2a3e51cc22fc, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/apps-engine@1.57.0-rc.0
  - @rocket.chat/core-typings@7.12.0-rc.0
  - @rocket.chat/model-typings@1.8.1-rc.0

  </details>

## 0.5.19

### Patch Changes

- <details><summary>Updated dependencies [f139c0d42790f0df076f32b4184f6b846bcdbc26, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, 3484c1fa14beafa62460f00de5a89cbfa4fa0db5, b0a4602a4461200b9872b2b073ec56fa55ecb466, 72d9474b2f9149d8690d3483237bd2273d6799ac]:</summary>
  - @rocket.chat/apps-engine@1.56.0
  - @rocket.chat/model-typings@1.8.0
  - @rocket.chat/core-typings@7.11.0

  </details>

## 0.5.19-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/model-typings@1.8.0-rc.7

  </details>

## 0.5.19-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/model-typings@1.8.0-rc.6

  </details>

## 0.5.18-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/model-typings@1.8.0-rc.5

  </details>

## 0.5.18-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/model-typings@1.8.0-rc.4

  </details>

## 0.5.18-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/model-typings@1.8.0-rc.3

  </details>

## 0.5.18-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/model-typings@1.8.0-rc.2

  </details>

## 0.5.18-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/model-typings@1.8.0-rc.1

  </details>

## 0.5.18-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f139c0d42790f0df076f32b4184f6b846bcdbc26, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, 3484c1fa14beafa62460f00de5a89cbfa4fa0db5, b0a4602a4461200b9872b2b073ec56fa55ecb466, 72d9474b2f9149d8690d3483237bd2273d6799ac]:</summary>
  - @rocket.chat/apps-engine@1.56.0-rc.0
  - @rocket.chat/model-typings@1.8.0-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0

  </details>

## 0.5.18

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.2
  - @rocket.chat/model-typings@1.7.2

  </details>

## 0.5.17

### Patch Changes

- <details><summary>Updated dependencies [42cea259937ceea4ba8ec62627e4ca40e7e02320]:</summary>
  - @rocket.chat/apps-engine@1.55.1
  - @rocket.chat/core-typings@7.10.1
  - @rocket.chat/model-typings@1.7.1

  </details>

## 0.5.16

### Patch Changes

- <details><summary>Updated dependencies [b25f05acd07762387fa45d67a1241b982c192f5d, 22498de4e9de4467642f637d00cc8344ba876987, 128b228fcb0b2fda2967c88b07340be4b34a5470, fd32867fd4949bc2951a22075498ccb551cc6bbc, c0c8919723c8d1242973625d15db74c994318460, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, 42979690f3880d3c700582b7892020e37bc82be3, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/model-typings@1.7.0
  - @rocket.chat/apps-engine@1.55.0
  - @rocket.chat/core-typings@7.10.0

  </details>

## 0.5.16-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.6
  - @rocket.chat/model-typings@1.7.0-rc.6

  </details>

## 0.5.16-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.5
  - @rocket.chat/model-typings@1.7.0-rc.5
  </details>

## 0.5.13-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.4
  - @rocket.chat/model-typings@1.7.0-rc.4
  </details>

## 0.5.13-rc.3

### Patch Changes

- <details><summary>Updated dependencies [128b228fcb0b2fda2967c88b07340be4b34a5470]:</summary>
  - @rocket.chat/apps-engine@1.55.0-rc.1
  - @rocket.chat/core-typings@7.10.0-rc.3
  - @rocket.chat/model-typings@1.7.0-rc.3

  </details>

## 0.5.13-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.2
  - @rocket.chat/model-typings@1.7.0-rc.2
  </details>

## 0.5.13-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.1
  - @rocket.chat/model-typings@1.7.0-rc.1

  </details>

## 0.5.13-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b25f05acd07762387fa45d67a1241b982c192f5d, 22498de4e9de4467642f637d00cc8344ba876987, fd32867fd4949bc2951a22075498ccb551cc6bbc, c0c8919723c8d1242973625d15db74c994318460, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, 42979690f3880d3c700582b7892020e37bc82be3, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/model-typings@1.7.0-rc.0
  - @rocket.chat/apps-engine@1.55.0-rc.0
  - @rocket.chat/core-typings@7.10.0-rc.0

  </details>

## 0.5.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@7.9.3
  - @rocket.chat/model-typings@1.6.15
  </details>

## 0.5.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.2
  - @rocket.chat/model-typings@1.6.14
  </details>

## 0.5.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/core-typings@7.9.1
    - @rocket.chat/model-typings@1.6.13
  </details>

## 0.5.12

### Patch Changes

- <details><summary>Updated dependencies [459f635a5160fcb0f73fb96b267f76145c11b3e4, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, cfabf2684046e1e336b1f81d548a081c25419677, e5eda7eb5c3e45ff0798559922c732f5b537d023, 9826bc2ed9a3a4232ce6d5d436c3f489f2d4192b]:</summary>
  - @rocket.chat/model-typings@1.6.12
  - @rocket.chat/apps-engine@1.54.0
  - @rocket.chat/core-typings@7.9.0

  </details>

## 0.5.12-rc.2

### Patch Changes

- <details><summary>Updated dependencies [cfabf2684046e1e336b1f81d548a081c25419677]:</summary>
  - @rocket.chat/apps-engine@1.54.0-rc.1
  - @rocket.chat/core-typings@7.9.0-rc.2
  - @rocket.chat/model-typings@1.6.11-rc.2

  </details>

## 0.5.12-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.1
  - @rocket.chat/model-typings@1.6.11-rc.1

  </details>

## 0.5.12-rc.0

### Patch Changes

- <details><summary>Updated dependencies [459f635a5160fcb0f73fb96b267f76145c11b3e4, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, e5eda7eb5c3e45ff0798559922c732f5b537d023, 9826bc2ed9a3a4232ce6d5d436c3f489f2d4192b]:</summary>
  - @rocket.chat/model-typings@1.6.11-rc.0
  - @rocket.chat/apps-engine@1.54.0-rc.0
  - @rocket.chat/core-typings@7.9.0-rc.0

  </details>

## 0.5.11

### Patch Changes

- <details><summary>Updated dependencies [3c914ca4b4f9ae3246b149409c893b7610ae6570]:</summary>
  - @rocket.chat/apps-engine@1.53.1
  - @rocket.chat/core-typings@7.8.3
  - @rocket.chat/model-typings@1.6.11

  </details>

## 0.5.10

### Patch Changes

- <details><summary>Updated dependencies [617caa8e7be9c650b96cc1fcc5b836eaa3e7ae39]:</summary>
  - @rocket.chat/model-typings@1.6.10
  - @rocket.chat/core-typings@7.8.2

  </details>

## 0.5.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.1
  - @rocket.chat/model-typings@1.6.9

  </details>

## 0.5.8

### Patch Changes

- <details><summary>Updated dependencies [5ac20e2a84200f8002ce454df693ada2653f3827, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c, de4293a1ca5af138437bf01a78e7c0450f437dc7]:</summary>
  - @rocket.chat/apps-engine@1.53.0
  - @rocket.chat/model-typings@1.6.8
  - @rocket.chat/core-typings@7.8.0

  </details>

## 0.5.8-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.9
  - @rocket.chat/model-typings@1.6.8-rc.9

  </details>

## 0.5.5-rc.8

### Patch Changes

- <details><summary>Updated dependencies [de4293a1ca5af138437bf01a78e7c0450f437dc7]:</summary>
  - @rocket.chat/apps-engine@1.53.0-rc.1
  - @rocket.chat/core-typings@7.8.0-rc.8
  - @rocket.chat/model-typings@1.6.5-rc.8

  </details>

## 0.5.5-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.7
  - @rocket.chat/model-typings@1.6.5-rc.7

  </details>

## 0.5.5-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.6
  - @rocket.chat/model-typings@1.6.5-rc.6

  </details>

## 0.5.5-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.5
  - @rocket.chat/model-typings@1.6.5-rc.5

  </details>

## 0.5.5-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.4
  - @rocket.chat/model-typings@1.6.5-rc.4

  </details>

## 0.5.5-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.3
  - @rocket.chat/model-typings@1.6.5-rc.3

  </details>

## 0.5.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.2
  - @rocket.chat/model-typings@1.6.5-rc.2

  </details>

## 0.5.5-rc.1

## 0.5.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.1
  - @rocket.chat/model-typings@1.6.5-rc.1
  </details>

## 0.5.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5ac20e2a84200f8002ce454df693ada2653f3827, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/apps-engine@1.53.0-rc.0
  - @rocket.chat/model-typings@1.6.5-rc.0
  - @rocket.chat/core-typings@7.8.0-rc.0
    </details>

## 0.5.7

### Patch Changes

- <details><summary>Updated dependencies [46662d78192b438914b2aedb974faa2367225fa5]:</summary>
  - @rocket.chat/apps-engine@1.52.1
  - @rocket.chat/core-typings@7.7.4
  - @rocket.chat/model-typings@1.6.7

  </details>

## 0.5.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.3
  - @rocket.chat/model-typings@1.6.6
  </details>

## 0.5.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.2
  - @rocket.chat/model-typings@1.6.5
    </details>

## 0.5.4

### Patch Changes

- <details><summary>Updated dependencies [710f6b2bc211ba1d06d701f99d17bf2405d19b32]:</summary>
  - @rocket.chat/model-typings@1.6.4
  - @rocket.chat/core-typings@7.7.1

  </details>

## 0.5.3

### Patch Changes

- <details><summary>Updated dependencies [7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 8d907087746dd75bd640c6d51ae0bbb7f3dc43c0, 6d36fc25a47281aad298edc6fc3a6e981d279f61]:</summary>
  - @rocket.chat/apps-engine@1.52.0
  - @rocket.chat/model-typings@1.6.3
  - @rocket.chat/core-typings@7.7.0

  </details>

## 0.5.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.6
  - @rocket.chat/model-typings@1.6.3-rc.6

  </details>

## 0.5.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.5
  - @rocket.chat/model-typings@1.6.3-rc.5

  </details>

## 0.5.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1-rc.4
  - @rocket.chat/model-typings@1.6.3-rc.4

  </details>

## 0.5.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.3
  - @rocket.chat/model-typings@1.6.1-rc.3
  </details>

## 0.5.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.2
  - @rocket.chat/model-typings@1.6.1-rc.2

  </details>

## 0.5.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.1
  - @rocket.chat/model-typings@1.6.1-rc.1

  </details>

## 0.5.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 8d907087746dd75bd640c6d51ae0bbb7f3dc43c0, 6d36fc25a47281aad298edc6fc3a6e981d279f61]:</summary>
  - @rocket.chat/apps-engine@1.52.0-rc.0
  - @rocket.chat/model-typings@1.6.1-rc.0
  - @rocket.chat/core-typings@7.7.0-rc.0

  </details>

## 0.5.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.2
  - @rocket.chat/model-typings@1.6.2

  </details>

## 0.5.1

### Patch Changes

- <details><summary>Updated dependencies [587c3cafbd631b4275fd05497d3e463713583cc0]:</summary>
  - @rocket.chat/apps-engine@1.51.1
  - @rocket.chat/core-typings@7.6.1
  - @rocket.chat/model-typings@1.6.1

  </details>

## 0.5.0

### Minor Changes

- ([#35280](https://github.com/RocketChat/Rocket.Chat/pull/35280)) Allows apps to react to department status changes.

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, d649a761edd71e1325a635b757ef1df2e5a778a4, bbd14f84214b4785f2b58cfeb8e9117bdfbf18e8, 45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0
  - @rocket.chat/apps-engine@1.51.0
  - @rocket.chat/model-typings@1.6.0

  </details>

## 0.5.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.8
  - @rocket.chat/model-typings@1.6.0-rc.8

  </details>

## 0.5.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.7
  - @rocket.chat/model-typings@1.6.0-rc.7

  </details>

## 0.5.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.6
  - @rocket.chat/model-typings@1.6.0-rc.6

  </details>

## 0.5.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.5
  - @rocket.chat/model-typings@1.6.0-rc.5

  </details>

## 0.5.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.4
  - @rocket.chat/model-typings@1.6.0-rc.4

  </details>

## 0.5.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.3
  - @rocket.chat/model-typings@1.6.0-rc.3

  </details>

## 0.5.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.2
  - @rocket.chat/model-typings@1.6.0-rc.2

  </details>

## 0.5.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.1
  - @rocket.chat/model-typings@1.6.0-rc.1

  </details>

## 0.5.0-rc.0

### Minor Changes

- ([#35280](https://github.com/RocketChat/Rocket.Chat/pull/35280)) Allows apps to react to department status changes.

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, d649a761edd71e1325a635b757ef1df2e5a778a4, bbd14f84214b4785f2b58cfeb8e9117bdfbf18e8, 45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.0
  - @rocket.chat/apps-engine@1.51.0-rc.0
  - @rocket.chat/model-typings@1.6.0-rc.0

  </details>

## 0.4.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.1
  - @rocket.chat/model-typings@1.5.1

  </details>

## 0.4.0

### Minor Changes

- ([#35486](https://github.com/RocketChat/Rocket.Chat/pull/35486)) Adds the executeLivechatRoomCreatePrevent hook to the Rocket.Chat Apps-Engine to prevent the creation of live chat rooms.

### Patch Changes

- <details><summary>Updated dependencies [3b5406172c5575f09e9f5a2cb3ff99122900afde, 4e9d3155db516718fdd28be30a53d0051c9144d3, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 38f1c508c9f95cd34744066019927add53470446, c618263e8e5fa9459f48d262e5dd9e20c59c1410, c44331e0d9b0e4e04d1ec64bea74b439a1125aa0, 0d96d633a653f52d07bc9ebeead16dcb90c75e2c, d7ea246e0f7837cd3cc93f99316683b75a2faa43]:</summary>
  - @rocket.chat/model-typings@1.5.0
  - @rocket.chat/apps-engine@1.50.0
  - @rocket.chat/core-typings@7.5.0

  </details>

## 0.4.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.5
  - @rocket.chat/model-typings@1.5.0-rc.5

  </details>

## 0.4.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies [c618263e8e5fa9459f48d262e5dd9e20c59c1410, d7ea246e0f7837cd3cc93f99316683b75a2faa43]:</summary>
  - @rocket.chat/apps-engine@1.50.0-rc.1
  - @rocket.chat/core-typings@7.5.0-rc.4
  - @rocket.chat/model-typings@1.5.0-rc.4

  </details>

## 0.4.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.3
  - @rocket.chat/model-typings@1.5.0-rc.3

  </details>

## 0.4.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.2
  - @rocket.chat/model-typings@1.5.0-rc.2

  </details>

## 0.4.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.1
  - @rocket.chat/model-typings@1.5.0-rc.1

  </details>

## 0.4.0-rc.0

### Minor Changes

- ([#35486](https://github.com/RocketChat/Rocket.Chat/pull/35486)) Adds the executeLivechatRoomCreatePrevent hook to the Rocket.Chat Apps-Engine to prevent the creation of live chat rooms.

### Patch Changes

- <details><summary>Updated dependencies [3b5406172c5575f09e9f5a2cb3ff99122900afde, 4e9d3155db516718fdd28be30a53d0051c9144d3, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 38f1c508c9f95cd34744066019927add53470446, c44331e0d9b0e4e04d1ec64bea74b439a1125aa0, 0d96d633a653f52d07bc9ebeead16dcb90c75e2c]:</summary>
  - @rocket.chat/model-typings@1.5.0-rc.0
  - @rocket.chat/apps-engine@1.50.0-rc.0
  - @rocket.chat/core-typings@7.5.0-rc.0

  </details>

## 0.3.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.1
  - @rocket.chat/model-typings@1.4.1

  </details>

## 0.3.0

### Minor Changes

- ([#35177](https://github.com/RocketChat/Rocket.Chat/pull/35177)) Adds a new IPostSystemMessageSent event, that is triggered whenever a new System Message is sent

### Patch Changes

- ([#35120](https://github.com/RocketChat/Rocket.Chat/pull/35120)) Fixes behavior of app updates that would save undesired field changes to documents

- <details><summary>Updated dependencies [d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, 2921a6aa6f7c971a29c8209574cfb66432bc9f47, f80ac66b006080313f4aa5a04706ff9c8790622b, 083fc49cf718e460dd6e8fcd72b98b42aeb6fc86, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, 271894fb3942d5d0ce3d669325d07fbbbc4bf112, 697a38d23590ac799f0f3c14a676fb6bea7e86ea, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/model-typings@1.4.0
  - @rocket.chat/core-typings@7.4.0
  - @rocket.chat/apps-engine@1.49.0

  </details>

## 0.3.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.5
  - @rocket.chat/model-typings@1.4.0-rc.5

  </details>

## 0.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.4
  - @rocket.chat/model-typings@1.4.0-rc.4

  </details>

## 0.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.3
  - @rocket.chat/model-typings@1.4.0-rc.3
  </details>

## 0.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.2
  - @rocket.chat/model-typings@1.4.0-rc.2

  </details>

## 0.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.1
  - @rocket.chat/model-typings@1.4.0-rc.1

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#35177](https://github.com/RocketChat/Rocket.Chat/pull/35177)) Adds a new IPostSystemMessageSent event, that is triggered whenever a new System Message is sent

### Patch Changes

- ([#35120](https://github.com/RocketChat/Rocket.Chat/pull/35120)) Fixes behavior of app updates that would save undesired field changes to documents

- <details><summary>Updated dependencies [d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, 2921a6aa6f7c971a29c8209574cfb66432bc9f47, f80ac66b006080313f4aa5a04706ff9c8790622b, 083fc49cf718e460dd6e8fcd72b98b42aeb6fc86, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, 271894fb3942d5d0ce3d669325d07fbbbc4bf112, 697a38d23590ac799f0f3c14a676fb6bea7e86ea, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/model-typings@1.4.0-rc.0
  - @rocket.chat/core-typings@7.4.0-rc.0
  - @rocket.chat/apps-engine@1.49.0-rc.0

  </details>

## 0.2.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.3
  - @rocket.chat/model-typings@1.3.3

  </details>

## 0.2.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.2
  - @rocket.chat/model-typings@1.3.2

  </details>

## 0.2.5

### Patch Changes

- <details><summary>Updated dependencies [b7905dfebe48d27d0d774fb23cc579ea9dfd01f4]:</summary>
  - @rocket.chat/model-typings@1.3.1
  - @rocket.chat/core-typings@7.3.1

  </details>

## 0.2.4

### Patch Changes

- <details><summary>Updated dependencies [79cba772bd8ae0a1e084687b47e05f312e85078a, 5506c406f4a22145ece065ad2b797225e94423ca, 8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, c0fa1c884cccab47f4e68dd81457c424cf176f11, b4ce5797b7fc52e851aa4afc54c4617fc12cbf72]:</summary>
  - @rocket.chat/model-typings@1.3.0
  - @rocket.chat/apps-engine@1.48.2
  - @rocket.chat/core-typings@7.3.0

  </details>

## 0.2.4-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.5
  - @rocket.chat/model-typings@1.3.0-rc.5

  </details>

## 0.2.4-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.4
  - @rocket.chat/model-typings@1.3.0-rc.4

  </details>

## 0.2.4-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.3
  - @rocket.chat/model-typings@1.3.0-rc.3

  </details>

## 0.2.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.2
  - @rocket.chat/model-typings@1.3.0-rc.2

  </details>

## 0.2.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.1
  - @rocket.chat/model-typings@1.3.0-rc.1

  </details>

## 0.2.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [79cba772bd8ae0a1e084687b47e05f312e85078a, 5506c406f4a22145ece065ad2b797225e94423ca, 8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, b4ce5797b7fc52e851aa4afc54c4617fc12cbf72]:</summary>
  - @rocket.chat/model-typings@1.3.0-rc.0
  - @rocket.chat/apps-engine@1.48.2-rc.0
  - @rocket.chat/core-typings@7.3.0-rc.0

  </details>

## 0.2.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.1
  - @rocket.chat/model-typings@1.2.1

  </details>

## 0.2.2

### Patch Changes

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, f11efb4011db4efcdbf978d4b76671028daeed6e, eb794b7fd6bf3ff5a37a38bccaba247ed36db744, c43220dcd8c1df86a6143d6553964ad2173903b3, 47f24c2fb795eee33cb021d56508298b8a548eec, f62326080d5e6ba36351cb0b6965a09f23856ac8, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, f62326080d5e6ba36351cb0b6965a09f23856ac8, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, f62326080d5e6ba36351cb0b6965a09f23856ac8, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8, f62326080d5e6ba36351cb0b6965a09f23856ac8]:</summary>
  - @rocket.chat/model-typings@1.2.0
  - @rocket.chat/core-typings@7.2.0
  - @rocket.chat/apps-engine@1.48.1

  </details>

## 0.2.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.3
  - @rocket.chat/model-typings@1.2.0-rc.3

  </details>

## 0.2.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies [c43220dcd8c1df86a6143d6553964ad2173903b3]:</summary>
  - @rocket.chat/apps-engine@1.48.1-rc.1
  - @rocket.chat/core-typings@7.2.0-rc.2
  - @rocket.chat/model-typings@1.2.0-rc.2

  </details>

## 0.2.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.1
  - @rocket.chat/model-typings@1.2.0-rc.1

  </details>

## 0.2.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, f11efb4011db4efcdbf978d4b76671028daeed6e, eb794b7fd6bf3ff5a37a38bccaba247ed36db744, 47f24c2fb795eee33cb021d56508298b8a548eec, f62326080d5e6ba36351cb0b6965a09f23856ac8, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, f62326080d5e6ba36351cb0b6965a09f23856ac8, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, f62326080d5e6ba36351cb0b6965a09f23856ac8, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8, f62326080d5e6ba36351cb0b6965a09f23856ac8]:</summary>
  - @rocket.chat/model-typings@1.2.0-rc.0
  - @rocket.chat/core-typings@7.2.0-rc.0
  - @rocket.chat/apps-engine@1.48.1-rc.0

  </details>

## 0.2.1

### Patch Changes

- <details><summary>Updated dependencies [82767d8fd8a52ac348e8aded1d238e688d36129b, 80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 3569b0a9c48f8b94ebaef2f8b607c52fdb8e570a, b4841cb7206d855d7a1bc7604683a5b4a48b7176, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0, ce7024af36fcde97b1da5b2731f6edc4a4c236b8, d398866dba725918017e3609807f9d0ab9b89b72, d398866dba725918017e3609807f9d0ab9b89b72]:</summary>
  - @rocket.chat/apps-engine@1.48.0
  - @rocket.chat/model-typings@1.1.0
  - @rocket.chat/core-typings@7.1.0

  </details>

## 0.2.1-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.3
  - @rocket.chat/model-typings@1.1.0-rc.3

  </details>

## 0.2.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.2
  - @rocket.chat/model-typings@1.1.0-rc.2

  </details>

## 0.2.1-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.1
  - @rocket.chat/model-typings@1.1.0-rc.1

  </details>

## 0.2.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [82767d8fd8a52ac348e8aded1d238e688d36129b, 80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 3569b0a9c48f8b94ebaef2f8b607c52fdb8e570a, b4841cb7206d855d7a1bc7604683a5b4a48b7176, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0, ce7024af36fcde97b1da5b2731f6edc4a4c236b8, d398866dba725918017e3609807f9d0ab9b89b72, d398866dba725918017e3609807f9d0ab9b89b72]:</summary>
  - @rocket.chat/apps-engine@1.48.0-rc.0
  - @rocket.chat/model-typings@1.1.0-rc.0
  - @rocket.chat/core-typings@7.1.0-rc.0

  </details>

## 0.2.0

### Patch Changes

- <details><summary>Updated dependencies [bcacbb1cee, d9fe5bbe0b, b338807d76, 5f9826bed6, a5f25e73b5, 3ea02d3cc1, e3629e065b, 03d148524b, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/model-typings@1.0.0
  - @rocket.chat/core-typings@7.0.0
  - @rocket.chat/apps-engine@1.47.0

  </details>

## 0.2.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.6
  - @rocket.chat/model-typings@1.0.0-rc.6

  </details>

## 0.2.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.5
  - @rocket.chat/model-typings@1.0.0-rc.5

  </details>

## 0.2.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.4
  - @rocket.chat/model-typings@1.0.0-rc.4

  </details>

## 0.2.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.3
  - @rocket.chat/model-typings@1.0.0-rc.3

  </details>

## 0.2.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.2
  - @rocket.chat/model-typings@1.0.0-rc.2

  </details>

## 0.2.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.1
  - @rocket.chat/model-typings@1.0.0-rc.1

  </details>

## 0.2.0-rc.0

### Minor Changes

- ([#33569](https://github.com/RocketChat/Rocket.Chat/pull/33569)) Adds a `source` field to livechat visitors, which stores the channel (eg API, widget, SMS, email-inbox, app) that's been used by the visitor to send messages.
  Uses the new `source` field to assure each visitor is linked to a single source, so that each connection through a distinct channel creates a new visitor.

### Patch Changes

- <details><summary>Updated dependencies [7726d68374, bcacbb1cee, d9fe5bbe0b, b338807d76, 5f9826bed6, a5f25e73b5, 3ea02d3cc1, e3629e065b, 03d148524b, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.0
  - @rocket.chat/model-typings@1.0.0-rc.0
  - @rocket.chat/apps-engine@1.47.0-rc.0

  </details>

## 0.1.8

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 274f4f5881, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/model-typings@0.8.0
  - @rocket.chat/core-typings@6.13.0

  </details>

## 0.1.8-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.6
  - @rocket.chat/model-typings@0.8.0-rc.6

  </details>

## 0.1.8-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.5
  - @rocket.chat/model-typings@0.8.0-rc.5

  </details>

## 0.1.8-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.4
  - @rocket.chat/model-typings@0.8.0-rc.4

  </details>

## 0.1.8-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.3
  - @rocket.chat/model-typings@0.8.0-rc.3

  </details>

## 0.1.8-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.2
  - @rocket.chat/model-typings@0.8.0-rc.2

  </details>

## 0.1.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.1
  - @rocket.chat/model-typings@0.8.0-rc.1

  </details>

## 0.1.8-rc.0

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 274f4f5881, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.0
  - @rocket.chat/core-typings@6.13.0-rc.0

  </details>

## 0.1.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.1
  - @rocket.chat/model-typings@0.7.1

  </details>

## 0.1.6

### Patch Changes

- <details><summary>Updated dependencies [7f88158036, 7937ff741a, a14c0678bb, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/model-typings@0.7.0
  - @rocket.chat/core-typings@6.12.0

  </details>

## 0.1.6-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.6
  - @rocket.chat/model-typings@0.7.0-rc.6

  </details>

## 0.1.6-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.5
  - @rocket.chat/model-typings@0.7.0-rc.5

  </details>

## 0.1.6-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.4
  - @rocket.chat/model-typings@0.7.0-rc.4

  </details>

## 0.1.6-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.3
  - @rocket.chat/model-typings@0.7.0-rc.3

  </details>

## 0.1.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.2
  - @rocket.chat/model-typings@0.7.0-rc.2

  </details>

## 0.1.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.1
  - @rocket.chat/model-typings@0.7.0-rc.1

  </details>

## 0.1.6-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7f88158036, 7937ff741a, a14c0678bb, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.0
  - @rocket.chat/core-typings@6.12.0-rc.0

  </details>

## 0.1.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.2
  - @rocket.chat/model-typings@0.6.2

  </details>

## 0.1.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.1
  - @rocket.chat/model-typings@0.6.1

  </details>

## 0.1.3

### Patch Changes

- ([#32719](https://github.com/RocketChat/Rocket.Chat/pull/32719)) Added the `user` param to apps-engine update method call, allowing apps' new `onUpdate` hook to know who triggered the update.

- <details><summary>Updated dependencies [439faa87d3, 03c8b066f9, 2d89a0c448, 439faa87d3, 24f7df4894, 264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/model-typings@0.6.0
  - @rocket.chat/core-typings@6.11.0

  </details>

## 0.1.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.6
  - @rocket.chat/model-typings@0.6.0-rc.6

  </details>

## 0.1.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.5
  - @rocket.chat/model-typings@0.6.0-rc.5

  </details>

## 0.1.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.4
  - @rocket.chat/model-typings@0.6.0-rc.4

  </details>

## 0.1.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.3
  - @rocket.chat/model-typings@0.6.0-rc.3

  </details>

## 0.1.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.2
  - @rocket.chat/model-typings@0.6.0-rc.2

  </details>

## 0.1.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.1
  - @rocket.chat/model-typings@0.6.0-rc.1

  </details>

## 0.1.3-rc.0

### Patch Changes

- ([#32719](https://github.com/RocketChat/Rocket.Chat/pull/32719)) Added the `user` param to apps-engine update method call, allowing apps' new `onUpdate` hook to know who triggered the update.

- <details><summary>Updated dependencies [439faa87d3, 03c8b066f9, 2d89a0c448, 439faa87d3, 24f7df4894, 264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.0
  - @rocket.chat/core-typings@6.11.0-rc.0

  </details>

## 0.1.2

### Patch Changes

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that prevented apps from being updated or uninstalled in some cases

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that prevented apps from handling errors during execution in some cases

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Improved Apps-Engine installation to prevent start up errors on manual installation setups

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that caused the video conference button on rooms to not recognize a video conference provider app in some cases

- <details><summary>Updated dependencies [ca6a9d8de8, ca6a9d8de8, ca6a9d8de8, ca6a9d8de8]:</summary>
  - @rocket.chat/core-typings@6.10.2
  - @rocket.chat/model-typings@0.5.2

  </details>

## 0.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.1
  - @rocket.chat/model-typings@0.5.1

  </details>

## 0.1.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [1240c874a5, eaf2f11a6c, 5f95c4ec6b, f75a2cb4bb, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0
  - @rocket.chat/model-typings@0.5.0

  </details>

## 0.1.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.7
  - @rocket.chat/model-typings@0.5.0-rc.7

  </details>

## 0.1.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.6
  - @rocket.chat/model-typings@0.5.0-rc.6

  </details>

## 0.1.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.5
  - @rocket.chat/model-typings@0.5.0-rc.5

  </details>

## 0.1.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.4
  - @rocket.chat/model-typings@0.5.0-rc.4

  </details>

## 0.1.0-rc.3

## 0.0.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.3
  - @rocket.chat/model-typings@0.5.0-rc.3

  </details>

## 0.1.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.2
  - @rocket.chat/model-typings@0.5.0-rc.2

  </details>

## 0.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.1
  - @rocket.chat/model-typings@0.5.0-rc.1

  </details>

## 0.1.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [1240c874a5, eaf2f11a6c, 5f95c4ec6b, f75a2cb4bb, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.0
  - @rocket.chat/model-typings@0.5.0-rc.0

## 0.0.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.3
  - @rocket.chat/model-typings@0.4.4

  </details>

## 0.0.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.2
  - @rocket.chat/model-typings@0.4.3

  </details>

## 0.0.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.1
  - @rocket.chat/model-typings@0.4.2

  </details>

## 0.0.6

### Patch Changes

- <details><summary>Updated dependencies [ff4e396416, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0
  - @rocket.chat/model-typings@0.4.1

  </details>

## 0.0.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.2
  - @rocket.chat/model-typings@0.4.1-rc.2

  </details>

## 0.0.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.1
  - @rocket.chat/model-typings@0.4.1-rc.1

  </details>

## 0.0.6-rc.0

### Patch Changes

- <details><summary>Updated dependencies [ff4e396416, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.0
  - @rocket.chat/model-typings@0.4.1-rc.0

  </details>

## 0.0.5

### Patch Changes

- ([#32374](https://github.com/RocketChat/Rocket.Chat/pull/32374)) Fixed an issue with some apps that didn't implement executeViewCloseHandler. This causes opened modals to be open forever on UI (unless Esc was clicked). This is because when the UI attempts to close it, it calls the aforementioned handler, and since it didn't exist, apps engine errored out.

  This returned an empty response to the UI, which ignored the response and continued to show the view.

- <details><summary>Updated dependencies [c47a8e3514, da45cb6998, b94ca7c30b, 4aba7c8a26]:</summary>
  - @rocket.chat/core-typings@6.8.0
  - @rocket.chat/model-typings@0.4.0

  </details>

## 0.0.5-rc.2

### Patch Changes

- ([#32374](https://github.com/RocketChat/Rocket.Chat/pull/32374)) Fixed an issue with some apps that didn't implement executeViewCloseHandler. This causes opened modals to be open forever on UI (unless Esc was clicked). This is because when the UI attempts to close it, it calls the aforementioned handler, and since it didn't exist, apps engine errored out.

  This returned an empty response to the UI, which ignored the response and continued to show the view.

- <details><summary>Updated dependencies [b94ca7c30b]:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.2
  - @rocket.chat/model-typings@0.4.0-rc.2

  </details>

## 0.0.5-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.1
  - @rocket.chat/model-typings@0.4.0-rc.1

  </details>

## 0.0.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c47a8e3514, da45cb6998, 4aba7c8a26]:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.0
  - @rocket.chat/model-typings@0.4.0-rc.0

## 0.0.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.2
  - @rocket.chat/model-typings@0.3.9
  </details>

## 0.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.1
  - @rocket.chat/model-typings@0.3.8

  </details>

## 0.0.2

### Patch Changes

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, 0570f6740a, b9e897a8f5]:</summary>
  - @rocket.chat/core-typings@6.7.0
  - @rocket.chat/model-typings@0.3.7

  </details>

## 0.0.2-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.4
  - @rocket.chat/model-typings@0.3.7-rc.4

  </details>

## 0.0.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.3
  - @rocket.chat/model-typings@0.3.7-rc.3

  </details>

## 0.0.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.2
  - @rocket.chat/model-typings@0.3.7-rc.2

  </details>

## 0.0.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.1
  - @rocket.chat/model-typings@0.3.7-rc.1

  </details>

## 0.0.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, 0570f6740a, b9e897a8f5]:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.0
  - @rocket.chat/model-typings@0.3.7-rc.0

  </details>
