# @rocket.chat/livechat Change Log

## 5.0.0-rc.0

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- ([#44036](https://github.com/RocketChat/Rocket.Chat/pull/44036)) Fixes Livechat accepting commands from unrelated windows. The widget normalizes message arguments to JSON and only syncs visitor, iframe and custom field data to the popout.

- <details><summary>Updated dependencies [704b6bbb90ede761db95da99cb2fd56a918dc24d, 5ce096236dc797e68367d426f381c7ed44a64d5d, 278d65254de81d83bc3ff80a928d81563c83dd71, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, a5bedf40a77ef9cd0afd7d0672ff7a46bdd6ed54, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, 780264b9259638c85988ad820dde4d0901f67521, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 472e418956be74122052f18f5e6eac80131e8547, b29f22ee7706e1296f86cd064bcc31098893d44d, 21c641fc23169830ff923a19268b1d896208a46d]:</summary>
  - @rocket.chat/fuselage-tokens@0.38.0-rc.0
  - @rocket.chat/gazzodown@38.0.0-rc.0
  - @rocket.chat/logo@0.34.0-rc.0
  - @rocket.chat/message-parser@0.33.2-rc.0
  - @rocket.chat/ui-kit@4.0.0-rc.0

  </details>

## 4.0.1

### Patch Changes

- ([#44666](https://github.com/RocketChat/Rocket.Chat/pull/44666) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes Livechat accepting commands from unrelated windows. The widget normalizes message arguments to JSON and only syncs visitor, iframe and custom field data to the popout.

## 4.0.0

### Minor Changes

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Adds the UiKit `container` block, a titled and optionally collapsible frame around other blocks, and the `layout` block, which arranges blocks in rows of up to 3 weighted items. Livechat draws the `fallback` blocks of a layout.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Renders more UiKit blocks in the Livechat widget (`callout`, `header`, `markdown`, `preview`, `table`, `video`, `context_actions` and `multi_static_select`) and lets visitors use app modals: the widget applies `modal.open`, `modal.push`, `modal.clear`, `modal.update`, `modal.close` and `errors` responses, and sends `viewSubmit` and `viewClosed`, which reach apps through the new `executeLivechatViewSubmitHandler` and `executeLivechatViewClosedHandler` methods.

### Patch Changes

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Gives the Livechat modal dialog semantics and focus handling: it has the `dialog` role (`alertdialog` for alerts and confirmations), is named by its title or message, moves focus into the dialog when it opens, keeps Tab inside it and returns focus to the opener when it closes

- ([#43611](https://github.com/RocketChat/Rocket.Chat/pull/43611)) Fixes the Livechat widget no longer showing new messages after a network outage longer than about a minute; the widget now keeps trying to reconnect until the server is reachable again

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac, fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, b096d6a2fbdabccbabc62b03d662c45f68d2e076, 42f9f7efa463480e5168ff054a66f9c086bbf809, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/fuselage-tokens@0.37.0
  - @rocket.chat/message-parser@0.33.1
  - @rocket.chat/ui-kit@3.0.0
  - @rocket.chat/gazzodown@37.0.0
  - @rocket.chat/logo@0.33.4

  </details>

## 4.0.0-rc.0

### Minor Changes

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Adds the UiKit `container` block, a titled and optionally collapsible frame around other blocks, and the `layout` block, which arranges blocks in rows of up to 3 weighted items. Livechat draws the `fallback` blocks of a layout.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Renders more UiKit blocks in the Livechat widget (`callout`, `header`, `markdown`, `preview`, `table`, `video`, `context_actions` and `multi_static_select`) and lets visitors use app modals: the widget applies `modal.open`, `modal.push`, `modal.clear`, `modal.update`, `modal.close` and `errors` responses, and sends `viewSubmit` and `viewClosed`, which reach apps through the new `executeLivechatViewSubmitHandler` and `executeLivechatViewClosedHandler` methods.

### Patch Changes

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Gives the Livechat modal dialog semantics and focus handling: it has the `dialog` role (`alertdialog` for alerts and confirmations), is named by its title or message, moves focus into the dialog when it opens, keeps Tab inside it and returns focus to the opener when it closes

- ([#43611](https://github.com/RocketChat/Rocket.Chat/pull/43611)) Fixes the Livechat widget no longer showing new messages after a network outage longer than about a minute; the widget now keeps trying to reconnect until the server is reachable again

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac, fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, b096d6a2fbdabccbabc62b03d662c45f68d2e076, 42f9f7efa463480e5168ff054a66f9c086bbf809, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/fuselage-tokens@0.37.0-rc.0
  - @rocket.chat/message-parser@0.33.1-rc.0
  - @rocket.chat/ui-kit@3.0.0-rc.0
  - @rocket.chat/gazzodown@37.0.0-rc.0
  - @rocket.chat/logo@0.33.4-rc.0

  </details>

## 3.0.0

### Minor Changes

- ([#42562](https://github.com/RocketChat/Rocket.Chat/pull/42562)) Adds `accessibility_label` to UiKit buttons: screen readers announce it instead of the button text, for buttons whose visible text is ambiguous on its own.

### Patch Changes

- ([#42976](https://github.com/RocketChat/Rocket.Chat/pull/42976)) Stops re-rendering every component that talks to the server whenever the connection status changes, including on each reconnection attempt

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the Livechat client ignoring a visitor token set through `credentials.token`, `onQueuePositionChange` subscribing without the visitor token, and visitor endpoints throwing synchronously instead of rejecting when there is no token

- ([#40697](https://github.com/RocketChat/Rocket.Chat/pull/40697) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds support for registering multiple phone numbers with labels per user. **Breaking:** the `phone` user field is replaced by the `phones` array (`{ number, label? }[]`); existing numbers are migrated automatically on upgrade.

- ([#42560](https://github.com/RocketChat/Rocket.Chat/pull/42560)) Fixes UiKit buttons, icon buttons and overflow options opening `javascript:`, `data:` and `vbscript:` URLs sent by apps. Those URLs are now ignored; every other URL, including app deep links and relative URLs, still opens. Overflow options in the web client, which never opened their URL, now open it in a new tab without access to the opener. `@rocket.chat/ui-kit` exports the check as `isSafeUrl`.

- <details><summary>Updated dependencies [dd082311778ac467d36a72589bc675f1ab2b2cbe, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, c9aa43916295df79a799e53b8e09c58011991a97, c9aa43916295df79a799e53b8e09c58011991a97, 9e401e55fbd71b95dc7c4b273024219ce2564856, e2f037838f6226f4894faa28613cc86f6d6f8e2d, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, bb586dc723b3dccdf725d28f530b28cfa857020a, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 8fddbd4ebf2e4ac77a716b22a676077054506b7b]:</summary>
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/fuselage-tokens@0.36.0
  - @rocket.chat/logo@0.33.3
  - @rocket.chat/message-parser@0.33.0
  - @rocket.chat/gazzodown@36.0.0
  - @rocket.chat/ui-kit@2.0.0

  </details>

## 3.0.0-rc.0

### Minor Changes

- ([#42562](https://github.com/RocketChat/Rocket.Chat/pull/42562)) Adds `accessibility_label` to UiKit buttons: screen readers announce it instead of the button text, for buttons whose visible text is ambiguous on its own.

### Patch Changes

- ([#42976](https://github.com/RocketChat/Rocket.Chat/pull/42976)) Stops re-rendering every component that talks to the server whenever the connection status changes, including on each reconnection attempt

- ([#42953](https://github.com/RocketChat/Rocket.Chat/pull/42953)) Fixes the Livechat client ignoring a visitor token set through `credentials.token`, `onQueuePositionChange` subscribing without the visitor token, and visitor endpoints throwing synchronously instead of rejecting when there is no token

- ([#40697](https://github.com/RocketChat/Rocket.Chat/pull/40697) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds support for registering multiple phone numbers with labels per user. **Breaking:** the `phone` user field is replaced by the `phones` array (`{ number, label? }[]`); existing numbers are migrated automatically on upgrade.

- ([#42560](https://github.com/RocketChat/Rocket.Chat/pull/42560)) Fixes UiKit buttons, icon buttons and overflow options opening `javascript:`, `data:` and `vbscript:` URLs sent by apps. Those URLs are now ignored; every other URL, including app deep links and relative URLs, still opens. Overflow options in the web client, which never opened their URL, now open it in a new tab without access to the opener. `@rocket.chat/ui-kit` exports the check as `isSafeUrl`.

- <details><summary>Updated dependencies [dd082311778ac467d36a72589bc675f1ab2b2cbe, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, c9aa43916295df79a799e53b8e09c58011991a97, c9aa43916295df79a799e53b8e09c58011991a97, 9e401e55fbd71b95dc7c4b273024219ce2564856, e2f037838f6226f4894faa28613cc86f6d6f8e2d, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, bb586dc723b3dccdf725d28f530b28cfa857020a, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 8fddbd4ebf2e4ac77a716b22a676077054506b7b]:</summary>
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/fuselage-tokens@0.36.0-rc.0
  - @rocket.chat/logo@0.33.3-rc.0
  - @rocket.chat/message-parser@0.33.0-rc.0
  - @rocket.chat/gazzodown@36.0.0-rc.0
  - @rocket.chat/ui-kit@2.0.0-rc.0
  - @rocket.chat/random@1.2.4

  </details>

## 2.1.8

### Patch Changes

- <details><summary>Updated dependencies [71cb69992cf9f6a85fff7278dbf5481b64b5c735, 37faaa89ad1b4b721d6054e40a91327bd8140525]:</summary>
  - @rocket.chat/random@1.2.4
  - @rocket.chat/ui-kit@1.2.0
  - @rocket.chat/gazzodown@35.0.0

  </details>

## 2.1.8-rc.0

### Patch Changes

- <details><summary>Updated dependencies [71cb69992cf9f6a85fff7278dbf5481b64b5c735, 37faaa89ad1b4b721d6054e40a91327bd8140525]:</summary>
  - @rocket.chat/random@1.2.4-rc.0
  - @rocket.chat/ui-kit@1.2.0-rc.0
  - @rocket.chat/gazzodown@35.0.0-rc.0

  </details>

## 2.1.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@34.0.0

  </details>

## 2.1.7-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/emitter@0.33.0
  - @rocket.chat/gazzodown@34.0.0-rc.0
  - @rocket.chat/message-parser@0.32.0
  - @rocket.chat/random@1.2.3
  - @rocket.chat/ui-kit@1.1.0

  </details>

## 2.1.6

### Patch Changes

- <details><summary>Updated dependencies [70c0ff0967cc50144dba4971fc7c3f3e996264a3, eec6083bb88f0caa1bd0de28b93b926a11c17507, adc15707128bc3fbe1ccd1cd57e9d30a702fa6ca, 4117a1d3fb07905e8c9488a96f368747b48d528e, e5da5d016948c9bb5cfd784a65396e08e61264c4, 70c0ff0967cc50144dba4971fc7c3f3e996264a3]:</summary>
  - @rocket.chat/gazzodown@33.0.0
  - @rocket.chat/message-parser@0.32.0

  </details>

## 2.1.6-rc.0

### Patch Changes

- <details><summary>Updated dependencies [70c0ff0967cc50144dba4971fc7c3f3e996264a3, eec6083bb88f0caa1bd0de28b93b926a11c17507, adc15707128bc3fbe1ccd1cd57e9d30a702fa6ca, 4117a1d3fb07905e8c9488a96f368747b48d528e, e5da5d016948c9bb5cfd784a65396e08e61264c4, 70c0ff0967cc50144dba4971fc7c3f3e996264a3]:</summary>
  - @rocket.chat/gazzodown@33.0.0-rc.0
  - @rocket.chat/message-parser@0.32.0-rc.0

  </details>

## 2.1.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@32.0.0

  </details>

## 2.1.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@32.0.0-rc.0

  </details>

## 2.1.4

### Patch Changes

- <details><summary>Updated dependencies [90f15e32ae843ed146ccf711ee3201408d1e8731, d427b808c1f79d9d1baa05bb5b5ef805b6ef5f6d, 0b7a76367d650793c271160e01798ebbb5fe0d26, 90f15e32ae843ed146ccf711ee3201408d1e8731]:</summary>
  - @rocket.chat/ui-kit@1.1.0
  - @rocket.chat/gazzodown@31.0.0

  </details>

## 2.1.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [90f15e32ae843ed146ccf711ee3201408d1e8731, d427b808c1f79d9d1baa05bb5b5ef805b6ef5f6d, 0b7a76367d650793c271160e01798ebbb5fe0d26, 90f15e32ae843ed146ccf711ee3201408d1e8731]:</summary>
  - @rocket.chat/ui-kit@1.1.0-rc.0
  - @rocket.chat/gazzodown@31.0.0-rc.0

  </details>

## 2.1.3

### Patch Changes

- <details><summary>Updated dependencies [53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951]:</summary>
  - @rocket.chat/message-parser@0.31.36
  - @rocket.chat/gazzodown@30.0.0

  </details>

## 2.1.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@30.0.0-rc.2

  </details>

## 2.1.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@30.0.0-rc.1

  </details>

## 2.1.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@29.0.2

  </details>

## 2.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@29.0.1

  </details>

## 2.1.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951]:</summary>
  - @rocket.chat/message-parser@0.31.36-rc.0
  - @rocket.chat/gazzodown@30.0.0-rc.0

  </details>

## 2.1.0

### Minor Changes

- ([#39268](https://github.com/RocketChat/Rocket.Chat/pull/39268)) refactor(ui-kit): Remove UiKit deprecations

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [d1bf2cc675e80403659d388a1fbbdc6f73889dad, 02b1e6e6a184850d21e335077ca30382a1c7a66b, 9a70095296dbf516b0113a9a65e09f25137b2eaf, 87f9262af4a543d52642a54e1ef546d509a79e23, 539659af22bc19880eda047dfc0b152472ccb65c, b1b1d6ccd81c90d231a7e594f834965c6e5f4fae]:</summary>
  - @rocket.chat/message-parser@0.31.35
  - @rocket.chat/ui-kit@1.0.0
  - @rocket.chat/gazzodown@29.0.0
  - @rocket.chat/random@1.2.3

  </details>

## 2.1.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@29.0.0-rc.4

  </details>

## 2.1.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@29.0.0-rc.3

  </details>

## 2.1.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@29.0.0-rc.2

  </details>

## 2.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@29.0.0-rc.1

  </details>

## 2.1.0-rc.0

### Minor Changes

- ([#39268](https://github.com/RocketChat/Rocket.Chat/pull/39268)) refactor(ui-kit): Remove UiKit deprecations

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [d1bf2cc675e80403659d388a1fbbdc6f73889dad, 02b1e6e6a184850d21e335077ca30382a1c7a66b, 9a70095296dbf516b0113a9a65e09f25137b2eaf, 87f9262af4a543d52642a54e1ef546d509a79e23, 539659af22bc19880eda047dfc0b152472ccb65c, b1b1d6ccd81c90d231a7e594f834965c6e5f4fae]:</summary>
  - @rocket.chat/message-parser@0.31.35-rc.0
  - @rocket.chat/ui-kit@1.0.0-rc.0
  - @rocket.chat/gazzodown@29.0.0-rc.0
  - @rocket.chat/random@1.2.3-rc.0

  </details>

## 2.0.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@28.0.1

  </details>

## 2.0.4

### Patch Changes

- <details><summary>Updated dependencies [098f0a7467332f10a7bea5d435ae2ca3b5431fc9, 562d5ce6ad8afc67bef61e91939f8c21c4501610]:</summary>
  - @rocket.chat/message-parser@0.31.34
  - @rocket.chat/gazzodown@28.0.0

  </details>

## 2.0.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@28.0.0-rc.2

  </details>

## 2.0.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@28.0.0-rc.1

  </details>

## 2.0.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [098f0a7467332f10a7bea5d435ae2ca3b5431fc9, 562d5ce6ad8afc67bef61e91939f8c21c4501610]:</summary>
  - @rocket.chat/message-parser@0.31.34-rc.0
  - @rocket.chat/gazzodown@28.0.0-rc.0

  </details>

## 2.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@27.0.1

  </details>

## 2.0.2

### Patch Changes

- <details><summary>Updated dependencies [bed615ef323d4018f779cda013255ac9147e4cde]:</summary>
  - @rocket.chat/message-parser@0.31.33
  - @rocket.chat/gazzodown@27.0.0

  </details>

## 2.0.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies [bed615ef323d4018f779cda013255ac9147e4cde]:</summary>
  - @rocket.chat/message-parser@0.31.33-rc.0
  - @rocket.chat/gazzodown@27.0.0-rc.2

  </details>

## 2.0.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@27.0.0-rc.1
  </details>

## 2.0.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@27.0.0-rc.0

  </details>

## 2.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/gazzodown@26.0.1

</details>

## 2.0.0

### Major Changes

- ([#36871](https://github.com/RocketChat/Rocket.Chat/pull/36871)) Removes the `livechat:transfer` deprecated method
  Removes the `livechat/room.transfer` deprecated endpoint
  Creates the `livechat/visitor.department.transfer` for visitors department transfer use

### Patch Changes

- <details><summary>Updated dependencies [0c0258604632342f42fc36cabac2d6cfe0e477c4, d3538e7045c41f91b8c561d44e5485ff93b93745]:</summary>
  - @rocket.chat/gazzodown@26.0.0
  - @rocket.chat/ui-kit@0.39.0

  </details>

## 2.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@26.0.0-rc.5

  </details>

## 2.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@26.0.0-rc.4

  </details>

## 2.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@26.0.0-rc.3

  </details>

## 2.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@26.0.0-rc.2

  </details>

## 2.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@26.0.0-rc.1

  </details>

## 2.0.0-rc.0

### Major Changes

- ([#36871](https://github.com/RocketChat/Rocket.Chat/pull/36871)) Removes the `livechat:transfer` deprecated method
  Removes the `livechat/room.transfer` deprecated endpoint
  Creates the `livechat/visitor.department.transfer` for visitors department transfer use

### Patch Changes

- <details><summary>Updated dependencies [0c0258604632342f42fc36cabac2d6cfe0e477c4, d3538e7045c41f91b8c561d44e5485ff93b93745]:</summary>
  - @rocket.chat/gazzodown@26.0.0-rc.0
  - @rocket.chat/ui-kit@0.39.0-rc.0

  </details>

## 1.23.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@25.0.2

  </details>

## 1.23.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@25.0.1

  </details>

## 1.23.15

### Patch Changes

- <details><summary>Updated dependencies [44ca3b111f13ac1816a82ab0e4720e9886769c34]:</summary>
  - @rocket.chat/ui-kit@0.38.0
  - @rocket.chat/gazzodown@25.0.0

  </details>

## 1.23.15-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@25.0.0-rc.2

  </details>

## 1.23.15-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@25.0.0-rc.1
  </details>

## 1.23.14-rc.0

### Patch Changes

- <details><summary>Updated dependencies [44ca3b111f13ac1816a82ab0e4720e9886769c34]:</summary>
  - @rocket.chat/ui-kit@0.38.0-rc.0
  - @rocket.chat/gazzodown@25.0.0-rc.0

  </details>

## 1.23.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.2
  </details>

## 1.23.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.1

  </details>

## 1.23.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.0

  </details>

## 1.23.12-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.0-rc.4

  </details>

## 1.23.12-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.0-rc.3

  </details>

## 1.23.12-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.0-rc.2

  </details>

## 1.23.12-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.0-rc.1

  </details>

## 1.23.12-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@24.0.0-rc.0

  </details>

## 1.23.11

### Patch Changes

- <details><summary>Updated dependencies [d76a5578ed0e14fae2a041c0e09d565b28630d76, b0a4602a4461200b9872b2b073ec56fa55ecb466]:</summary>
  - @rocket.chat/gazzodown@23.0.0

  </details>

## 1.23.11-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.7

  </details>

## 1.23.11-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.6

  </details>

## 1.23.10-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.5

  </details>

## 1.23.10-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.4

  </details>

## 1.23.10-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.3

  </details>

## 1.23.10-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.2
  </details>

## 1.23.10-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.1

  </details>

## 1.23.10-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d76a5578ed0e14fae2a041c0e09d565b28630d76, b0a4602a4461200b9872b2b073ec56fa55ecb466]:</summary>
  - @rocket.chat/gazzodown@23.0.0-rc.0

  </details>

## 1.23.10

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.2

  </details>

## 1.23.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/gazzodown@22.0.1

  </details>

## 1.23.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.0

  </details>

## 1.23.8-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.0-rc.6

  </details>

## 1.23.8-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/gazzodown@22.0.0-rc.5
  </details>

## 1.23.5-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.0-rc.4
  </details>

## 1.23.5-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.0-rc.3
  </details>

## 1.23.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.0-rc.2

  </details>

## 1.23.5-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.0-rc.1

  </details>

## 1.23.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@22.0.0-rc.0

  </details>

## 1.23.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/gazzodown@21.0.3
  </details>

## 1.23.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@21.0.2
  </details>

## 1.23.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/gazzodown@21.0.1

</details>

## 1.23.4

### Patch Changes

- <details><summary>Updated dependencies [ba0cbd32657365abc2a10e50285e02b4e34bf674]:</summary>
  - @rocket.chat/gazzodown@21.0.0

  </details>

## 1.23.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@21.0.0-rc.2
  </details>

## 1.23.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@21.0.0-rc.1

  </details>

## 1.23.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [ba0cbd32657365abc2a10e50285e02b4e34bf674]:</summary>
  - @rocket.chat/gazzodown@21.0.0-rc.0

## 1.23.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.3

  </details>

## 1.23.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.2

  </details>

## 1.23.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.1

  </details>

## 1.23.0

### Minor Changes

- ([#36127](https://github.com/RocketChat/Rocket.Chat/pull/36127)) #### Adds support for hiding the "Expand chat" button in the Livechat widget.
  This can be configured via the widget API by passing the `hideExpandChat` option to the `setTheme` method, or through the Livechat Appearance settings page by enabling the "Hide 'Expand chat'" option.

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0

  </details>

## 1.23.0-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.9

  </details>

## 1.23.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.8

  </details>

## 1.23.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.7

  </details>

## 1.23.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.6

  </details>

## 1.23.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.5

  </details>

## 1.23.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.4

  </details>

## 1.23.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.3

  </details>

## 1.23.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.2

  </details>

## 1.23.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.1
  </details>

## 1.23.0-rc.0

### Minor Changes

- ([#36127](https://github.com/RocketChat/Rocket.Chat/pull/36127)) #### Adds support for hiding the "Expand chat" button in the Livechat widget.
  This can be configured via the widget API by passing the `hideExpandChat` option to the `setTheme` method, or through the Livechat Appearance settings page by enabling the "Hide 'Expand chat'" option.

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@20.0.0-rc.0

  </details>

## 1.22.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.4
  </details>

## 1.22.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.3
  </details>

## 1.22.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.2

  </details>

## 1.22.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.1

  </details>

## 1.22.11

### Patch Changes

- <details><summary>Updated dependencies [821cd886891370443117d7caa05c43fc7c3dd0c7]:</summary>
  - @rocket.chat/gazzodown@19.0.0

  </details>

## 1.22.11-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.0-rc.6

  </details>

## 1.22.11-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.0-rc.5

  </details>

## 1.22.11-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.0-rc.4

  </details>

## 1.22.11-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@19.0.0-rc.3
  </details>

## 1.22.10

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.2
  </details>

## 1.22.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.1
  </details>

## 1.22.9-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.2

  </details>

## 1.22.9-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.1

  </details>

## 1.22.9-rc.0

### Patch Changes

- <details><summary>Updated dependencies [821cd886891370443117d7caa05c43fc7c3dd0c7]:</summary>
  - @rocket.chat/gazzodown@19.0.0-rc.0

## 1.22.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0

  </details>

## 1.22.8-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.8

  </details>

## 1.22.8-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.7

  </details>

## 1.22.8-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.6

  </details>

## 1.22.8-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.5

  </details>

## 1.22.8-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.4

  </details>

## 1.22.8-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.3

  </details>

## 1.22.8-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.2

  </details>

## 1.22.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.1

  </details>

## 1.22.8-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@18.0.0-rc.0

  </details>

## 1.22.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@17.0.1

  </details>

## 1.22.6

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- ([#35205](https://github.com/RocketChat/Rocket.Chat/pull/35205)) Fixes livechat routing algorithm to ensure conversations are correctly assigned to the contact manager when triggers and/or automatic agent routing are enabled.

- ([#35555](https://github.com/RocketChat/Rocket.Chat/pull/35555)) Fixes an issue causing Livechat to disconnect from the websocket when registerGuest is called multiple times with the same token

- ([#35551](https://github.com/RocketChat/Rocket.Chat/pull/35551)) Fixes Livechat's setDepartment api method not updating the visitor's department as expected

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff, 335f19f5d08b7348263b574e4133ecf93145a79c]:</summary>
  - @rocket.chat/gazzodown@17.0.0
  - @rocket.chat/message-parser@0.31.32

  </details>

## 1.22.6-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@17.0.0-rc.5

  </details>

## 1.22.6-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@17.0.0-rc.4

  </details>

## 1.22.6-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@17.0.0-rc.3

  </details>

## 1.22.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@17.0.0-rc.2

  </details>

## 1.22.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@17.0.0-rc.1

  </details>

## 1.22.6-rc.0

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- ([#35205](https://github.com/RocketChat/Rocket.Chat/pull/35205)) Fixes livechat routing algorithm to ensure conversations are correctly assigned to the contact manager when triggers and/or automatic agent routing are enabled.

- ([#35555](https://github.com/RocketChat/Rocket.Chat/pull/35555)) Fixes an issue causing Livechat to disconnect from the websocket when registerGuest is called multiple times with the same token

- ([#35551](https://github.com/RocketChat/Rocket.Chat/pull/35551)) Fixes Livechat's setDepartment api method not updating the visitor's department as expected

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff, 335f19f5d08b7348263b574e4133ecf93145a79c]:</summary>
  - @rocket.chat/gazzodown@17.0.0-rc.0
  - @rocket.chat/message-parser@0.31.32-rc.0

  </details>

## 1.22.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.1

  </details>

## 1.22.4

### Patch Changes

- ([#35168](https://github.com/RocketChat/Rocket.Chat/pull/35168)) Fixes Livechat conversation not closing in a few scenarios due to cross-tab interference

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.0

  </details>

## 1.22.4-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.0-rc.5

  </details>

## 1.22.4-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.0-rc.4

  </details>

## 1.22.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.0-rc.3
  </details>

## 1.22.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.0-rc.2

  </details>

## 1.22.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.0-rc.1

  </details>

## 1.22.3-rc.0

### Patch Changes

- ([#35168](https://github.com/RocketChat/Rocket.Chat/pull/35168)) Fixes Livechat conversation not closing in a few scenarios due to cross-tab interference

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@16.0.0-rc.0

  </details>

## 1.22.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.3

  </details>

## 1.22.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.2

  </details>

## 1.22.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.1

  </details>

## 1.22.0

### Minor Changes

- ([#33060](https://github.com/RocketChat/Rocket.Chat/pull/33060)) Added `departmentsAllowedToForward` property to departments returned in the `livechat/config` endpoint

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.0

  </details>

## 1.22.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.0-rc.5

  </details>

## 1.22.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.0-rc.4

  </details>

## 1.22.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.0-rc.3

  </details>

## 1.22.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.0-rc.2

  </details>

## 1.22.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.0-rc.1

  </details>

## 1.22.0-rc.0

### Minor Changes

- ([#33060](https://github.com/RocketChat/Rocket.Chat/pull/33060)) Added `departmentsAllowedToForward` property to departments returned in the `livechat/config` endpoint

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@15.0.0-rc.0

  </details>

## 1.21.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@14.0.1

  </details>

## 1.21.1

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34158](https://github.com/RocketChat/Rocket.Chat/pull/34158)) Fixes issue that caused different sessions when opening a livechat popover in cross domain

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e]:</summary>
  - @rocket.chat/gazzodown@14.0.0

  </details>

## 1.21.1-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@14.0.0-rc.3

  </details>

## 1.21.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@14.0.0-rc.2

  </details>

## 1.21.1-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@14.0.0-rc.1

  </details>

## 1.21.1-rc.0

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34158](https://github.com/RocketChat/Rocket.Chat/pull/34158)) Fixes issue that caused different sessions when opening a livechat popover in cross domain

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e]:</summary>
  - @rocket.chat/gazzodown@14.0.0-rc.0

  </details>

## 1.21.0

### Minor Changes

- ([#33997](https://github.com/RocketChat/Rocket.Chat/pull/33997)) Prevent apps' subprocesses from crashing on unhandled rejections or uncaught exceptions

### Patch Changes

- ([#33911](https://github.com/RocketChat/Rocket.Chat/pull/33911)) Fixes the 'Finish Chat' option in Livechat appearing before the conversation is started, which caused the action to fail.

- ([#33944](https://github.com/RocketChat/Rocket.Chat/pull/33944)) Fixes livechat popout mode not working correctly in cross domain situations

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@13.0.0

  </details>

## 1.21.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@13.0.0-rc.3

  </details>

## 1.21.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@13.0.0-rc.2

  </details>

## 1.21.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@13.0.0-rc.1

  </details>

## 1.21.0-rc.0

### Minor Changes

- ([#33997](https://github.com/RocketChat/Rocket.Chat/pull/33997)) Prevent apps' subprocesses from crashing on unhandled rejections or uncaught exceptions

### Patch Changes

- ([#33911](https://github.com/RocketChat/Rocket.Chat/pull/33911)) Fixes the 'Finish Chat' option in Livechat appearing before the conversation is started, which caused the action to fail.

- ([#33944](https://github.com/RocketChat/Rocket.Chat/pull/33944)) Fixes livechat popout mode not working correctly in cross domain situations

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@13.0.0-rc.0

  </details>

## 1.20.1

### Patch Changes

- ([#33229](https://github.com/RocketChat/Rocket.Chat/pull/33229)) Fixes an issue where the unread message counter in the livechat widget does not update when a visitor receives their first response from an agent while the widget is minimized.

- <details><summary>Updated dependencies [687f1efd5f, 9274cf4586, debd3ffa22]:</summary>
  - @rocket.chat/ui-kit@0.37.0
  - @rocket.chat/gazzodown@12.0.0

  </details>

## 1.20.1-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@12.0.0-rc.6

  </details>

## 1.20.1-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@12.0.0-rc.5

  </details>

## 1.20.1-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@12.0.0-rc.4

  </details>

## 1.20.1-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@12.0.0-rc.3

  </details>

## 1.20.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@12.0.0-rc.2

  </details>

## 1.20.1-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@12.0.0-rc.1

  </details>

## 1.20.1-rc.0

### Patch Changes

- ([#33229](https://github.com/RocketChat/Rocket.Chat/pull/33229)) Fixes an issue where the unread message counter in the livechat widget does not update when a visitor receives their first response from an agent while the widget is minimized.

- <details><summary>Updated dependencies [687f1efd5f, 9274cf4586, debd3ffa22]:</summary>
  - @rocket.chat/ui-kit@0.37.0-rc.0
  - @rocket.chat/gazzodown@12.0.0-rc.0

  </details>

## 1.20.0

### Minor Changes

- ([#33139](https://github.com/RocketChat/Rocket.Chat/pull/33139)) Added new setting `Allow visitors to finish conversations` that allows admins to decide if omnichannel visitors can close a conversation or not. This doesn't affect agent's capabilities of room closing, neither apps using the livechat bridge to close rooms.
  However, if currently your integration relies on `livechat/room.close` endpoint for closing conversations, it's advised to use the authenticated version `livechat/room.closeByUser` of it before turning off this setting.

### Patch Changes

- ([#33229](https://github.com/RocketChat/Rocket.Chat/pull/33229)) Fixes an issue where the unread message counter in the livechat widget does not update when a visitor receives their first response from an agent while the widget is minimized.

- <details><summary>Updated dependencies [cd0d50016e, 79c16d315a]:</summary>
  - @rocket.chat/gazzodown@11.0.0
  - @rocket.chat/message-parser@0.31.31

  </details>

## 1.20.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@11.0.0-rc.6

  </details>

## 1.20.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@11.0.0-rc.5

  </details>

## 1.20.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@11.0.0-rc.4

  </details>

## 1.20.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@11.0.0-rc.3

  </details>

## 1.20.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@11.0.0-rc.2

  </details>

## 1.20.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@11.0.0-rc.1

  </details>

## 1.20.0-rc.0

### Minor Changes

- ([#33139](https://github.com/RocketChat/Rocket.Chat/pull/33139)) Added new setting `Allow visitors to finish conversations` that allows admins to decide if omnichannel visitors can close a conversation or not. This doesn't affect agent's capabilities of room closing, neither apps using the livechat bridge to close rooms.
  However, if currently your integration relies on `livechat/room.close` endpoint for closing conversations, it's advised to use the authenticated version `livechat/room.closeByUser` of it before turning off this setting.

### Patch Changes

- <details><summary>Updated dependencies [cd0d50016e, 79c16d315a]:</summary>
  - @rocket.chat/gazzodown@11.0.0-rc.0
  - @rocket.chat/message-parser@0.31.30-rc.0

  </details>

## 1.19.4

### Patch Changes

- <details><summary>Updated dependencies [3cbb9f6252]:</summary>
  - @rocket.chat/message-parser@0.31.30
  - @rocket.chat/gazzodown@10.0.1

  </details>

## 1.19.3

### Patch Changes

- ([#32928](https://github.com/RocketChat/Rocket.Chat/pull/32928)) Fixed issue where `after-registration-triggers` would show up in a page when the user was not yet registered

- <details><summary>Updated dependencies [8ea6517c4e, c11f3722df]:</summary>
  - @rocket.chat/gazzodown@10.0.0
  - @rocket.chat/ui-kit@0.36.1

  </details>

## 1.19.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@10.0.0-rc.6

  </details>

## 1.19.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@10.0.0-rc.5

  </details>

## 1.19.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@10.0.0-rc.4

  </details>

## 1.19.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@10.0.0-rc.3

  </details>

## 1.19.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@10.0.0-rc.2

  </details>

## 1.19.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@10.0.0-rc.1

  </details>

## 1.19.3-rc.0

### Patch Changes

- ([#32928](https://github.com/RocketChat/Rocket.Chat/pull/32928)) Fixed issue where `after-registration-triggers` would show up in a page when the user was not yet registered

- <details><summary>Updated dependencies [8ea6517c4e, c11f3722df]:</summary>
  - @rocket.chat/gazzodown@10.0.0-rc.0
  - @rocket.chat/ui-kit@0.36.1-rc.0

  </details>

## 1.19.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.2

  </details>

## 1.19.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.1

  </details>

## 1.19.0

### Minor Changes

- ([#32498](https://github.com/RocketChat/Rocket.Chat/pull/32498)) Created a `transferChat` Livechat API endpoint for transferring chats programmatically, the endpoint has all the limitations & permissions required that transferring via UI has

### Patch Changes

- ([#32692](https://github.com/RocketChat/Rocket.Chat/pull/32692)) Fixed an issue that caused the widget to set the wrong department when using the setDepartment Livechat api endpoint in conjunction with a Livechat Trigger

- ([#32626](https://github.com/RocketChat/Rocket.Chat/pull/32626)) livechat `setDepartment` livechat api fixes:
  - Changing department didn't reflect on the registration form in real time
  - Changing the department mid conversation didn't transfer the chat
  - Depending on the state of the department, it couldn't be set as default
- <details><summary>Updated dependencies [2d89a0c448]:</summary>
  - @rocket.chat/ui-kit@0.36.0
  - @rocket.chat/gazzodown@9.0.0

  </details>

## 1.19.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.0-rc.6

  </details>

## 1.19.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.0-rc.5

  </details>

## 1.19.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.0-rc.4

  </details>

## 1.19.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.0-rc.3

  </details>

## 1.19.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.0-rc.2

  </details>

## 1.19.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@9.0.0-rc.1

  </details>

## 1.19.0-rc.0

### Minor Changes

- ([#32498](https://github.com/RocketChat/Rocket.Chat/pull/32498)) Created a `transferChat` Livechat API endpoint for transferring chats programmatically, the endpoint has all the limitations & permissions required that transferring via UI has

### Patch Changes

- ([#32692](https://github.com/RocketChat/Rocket.Chat/pull/32692)) Fixed an issue that caused the widget to set the wrong department when using the setDepartment Livechat api endpoint in conjunction with a Livechat Trigger

- ([#32626](https://github.com/RocketChat/Rocket.Chat/pull/32626)) livechat `setDepartment` livechat api fixes:
  - Changing department didn't reflect on the registration form in real time
  - Changing the department mid conversation didn't transfer the chat
  - Depending on the state of the department, it couldn't be set as default
- <details><summary>Updated dependencies [2d89a0c448]:</summary>
  - @rocket.chat/ui-kit@0.36.0-rc.0
  - @rocket.chat/gazzodown@9.0.0-rc.0

## 1.18.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.2

  </details>
  </details>

## 1.18.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.1

  </details>

## 1.18.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [a565999ae0, 59df102d0c, 4f72d62aa7]:</summary>
  - @rocket.chat/ui-kit@0.35.0
  - @rocket.chat/gazzodown@8.0.0

  </details>

## 1.18.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.0-rc.7

  </details>

## 1.18.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.0-rc.6

  </details>

## 1.18.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.0-rc.5

  </details>

## 1.18.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.0-rc.4

  </details>

## 1.18.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.0-rc.3

  </details>

## 1.18.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.0-rc.2

  </details>

## 1.18.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@8.0.0-rc.1

  </details>

## 1.18.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [a565999ae0, 59df102d0c, 4f72d62aa7]:</summary>
  - @rocket.chat/ui-kit@0.35.0-rc.0
  - @rocket.chat/gazzodown@8.0.0-rc.0

  </details>

## 1.17.3

### Patch Changes

- ([#32683](https://github.com/RocketChat/Rocket.Chat/pull/32683) by [@dionisio-bot](https://github.com/dionisio-bot)) livechat `setDepartment` livechat api fixes:
  - Changing department didn't reflect on the registration form in real time
  - Changing the department mid conversation didn't transfer the chat
  - Depending on the state of the department, it couldn't be set as default
- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@7.0.3

  </details>

## 1.17.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@7.0.2

  </details>

## 1.17.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@7.0.1

  </details>

## 1.17.0

### Minor Changes

- ([#32233](https://github.com/RocketChat/Rocket.Chat/pull/32233)) Makes the triggers fired by the condition `after-guest-registration` persist on the livechat client, it will persist through reloads and pagination, only reseting when a conversation is closed (no changes were done on the agent side of the conversation)

### Patch Changes

- <details><summary>Updated dependencies [ee5cdfc367]:</summary>
  - @rocket.chat/ui-kit@0.34.0
  - @rocket.chat/gazzodown@7.0.0

  </details>

## 1.17.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@7.0.0-rc.2

  </details>

## 1.17.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@7.0.0-rc.1

  </details>

## 1.17.0-rc.0

### Minor Changes

- ([#32233](https://github.com/RocketChat/Rocket.Chat/pull/32233)) Makes the triggers fired by the condition `after-guest-registration` persist on the livechat client, it will persist through reloads and pagination, only reseting when a conversation is closed (no changes were done on the agent side of the conversation)

### Patch Changes

- <details><summary>Updated dependencies [ee5cdfc367]:</summary>
  - @rocket.chat/ui-kit@0.34.0-rc.0
  - @rocket.chat/gazzodown@7.0.0-rc.0

  </details>

## 1.16.0

### Patch Changes

- ([#31765](https://github.com/RocketChat/Rocket.Chat/pull/31765)) Fixes the livechat client ignoring the `livechat_fileuploads_enabled` setting when uploading files

- ([#32069](https://github.com/RocketChat/Rocket.Chat/pull/32069)) Livechat: A registered user loses their messages if 'registerGuest' is called using the same token.

- ([#32135](https://github.com/RocketChat/Rocket.Chat/pull/32135)) Fixes issue causing a desync in different browser windows when a chat is closed and started again

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@6.0.0
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/random@1.2.2
  - @rocket.chat/ui-kit@0.33.0

  </details>

## 1.16.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@6.0.0-rc.2

  </details>

## 1.16.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@6.0.0-rc.1

  </details>

## 1.16.0-rc.0

### Patch Changes

- ([#31765](https://github.com/RocketChat/Rocket.Chat/pull/31765)) Fixes the livechat client ignoring the `livechat_fileuploads_enabled` setting when uploading files

- ([#32069](https://github.com/RocketChat/Rocket.Chat/pull/32069)) Livechat: A registered user loses their messages if 'registerGuest' is called using the same token.

- ([#32135](https://github.com/RocketChat/Rocket.Chat/pull/32135)) Fixes issue causing a desync in different browser windows when a chat is closed and started again

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@6.0.0-rc.0
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/random@1.2.2
  - @rocket.chat/ui-kit@0.33.0

## 1.15.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@5.0.2

  </details>

## 1.15.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@5.0.1

  </details>

## 1.15.0

### Minor Changes

- ([#31820](https://github.com/RocketChat/Rocket.Chat/pull/31820)) **Added the ability for premium workspaces to hide Rocket.Chat's watermark as well as change the Livechat widget's logo**

  The new settings (named below) can be found in the Omnichannel workspace settings within the livechat section.

  - Hide "powered by Rocket.Chat"
  - Livechat widget logo (svg, png, jpg)

- ([#31751](https://github.com/RocketChat/Rocket.Chat/pull/31751)) Added Livechat setting `Hide system messages` & API method `setHiddenSystemMessages`, to customize system message visibility within the widget.

- ([#31772](https://github.com/RocketChat/Rocket.Chat/pull/31772)) Improved Livechat's theming capabilities

  | Name (`setTheme`, `initialize`) | Workspace setting                      | Default value | Description                                                                                                                                                |
  | ------------------------------- | -------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `position`                      | Livechat widget position on the screen | `right`       | Changes the widget position on the screen. Can be `left` or `right`                                                                                        |
  | `background`                    | Livechat background                    | `N/A`         | Changes the message list background. Accepts the same values as the CSS property [background](https://developer.mozilla.org/en-US/docs/Web/CSS/background) |
  | `guestBubbleBackgroundColor`    | `N/A`                                  | `N/A`         | Changes the guest's message bubble background color                                                                                                        |
  | `agentBubbleBackgroundColor`    | `N/A`                                  | `N/A`         | Changes the agent's message bubble background color                                                                                                        |
  | `hideGuestAvatar`               | `N/A`                                  | `false`       | Hides/shows the guest avatar                                                                                                                               |
  | `hideAgentAvatar`               | `N/A`                                  | `true`        | Hides/shows the agent avatar                                                                                                                               |

- ([#30924](https://github.com/RocketChat/Rocket.Chat/pull/30924)) chore: Refactor & Improve Livechat Widget API
  Refactors and adds better error handling to the widget's API calls
- ([#31268](https://github.com/RocketChat/Rocket.Chat/pull/31268)) Added new Livechat trigger action "Send message (external service)"

### Patch Changes

- ([#31663](https://github.com/RocketChat/Rocket.Chat/pull/31663)) Fixes issue causing the setDepartment Livechat API overriding some triggers conditions

- ([#31718](https://github.com/RocketChat/Rocket.Chat/pull/31718)) Allows the after-guest-registration trigger to run when starting a new chat after finishing a chat when the clear guest data when chat ended setting is set to false

- ([#32069](https://github.com/RocketChat/Rocket.Chat/pull/32069)) Livechat: A registered user loses their messages if 'registerGuest' is called using the same token.

- ([#32031](https://github.com/RocketChat/Rocket.Chat/pull/32031)) Fixes issue where the livechat offline form would render even when disabled

- ([#31752](https://github.com/RocketChat/Rocket.Chat/pull/31752)) fixed livechat UI blinking different colors when the chat is finished

- ([#31792](https://github.com/RocketChat/Rocket.Chat/pull/31792)) Fixes issue of the `setDepartment` Livechat API method not setting the store value properly (is was only setting on the guest object)

- ([#32135](https://github.com/RocketChat/Rocket.Chat/pull/32135)) Fixes issue causing a desync in different browser windows when a chat is closed and started again

- <details><summary>Updated dependencies [5ad65ff3da]:</summary>
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/gazzodown@5.0.0
  - @rocket.chat/random@1.2.2
  - @rocket.chat/ui-kit@0.33.0

  </details>

## 1.15.0-rc.4

### Patch Changes

- ([#32135](https://github.com/RocketChat/Rocket.Chat/pull/32135)) Fixes issue causing a desync in different browser windows when a chat is closed and started again

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@5.0.0-rc.4

  </details>

## 1.15.0-rc.3

### Patch Changes

- ([#32069](https://github.com/RocketChat/Rocket.Chat/pull/32069)) Livechat: A registered user loses their messages if 'registerGuest' is called using the same token.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@5.0.0-rc.3

  </details>

## 1.15.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@5.0.0-rc.2

  </details>

## 1.15.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@5.0.0-rc.1

  </details>

## 1.15.0-rc.0

### Minor Changes

- ([#31820](https://github.com/RocketChat/Rocket.Chat/pull/31820)) **Added the ability for premium workspaces to hide Rocket.Chat's watermark as well as change the Livechat widget's logo**

  The new settings (named below) can be found in the Omnichannel workspace settings within the livechat section.

  - Hide "powered by Rocket.Chat"
  - Livechat widget logo (svg, png, jpg)

- ([#31751](https://github.com/RocketChat/Rocket.Chat/pull/31751)) Added Livechat setting `Hide system messages` & API method `setHiddenSystemMessages`, to customize system message visibility within the widget.

- ([#31772](https://github.com/RocketChat/Rocket.Chat/pull/31772)) Improved Livechat's theming capabilities

  | Name (`setTheme`, `initialize`) | Workspace setting                      | Default value | Description                                                                                                                                                |
  | ------------------------------- | -------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `position`                      | Livechat widget position on the screen | `right`       | Changes the widget position on the screen. Can be `left` or `right`                                                                                        |
  | `background`                    | Livechat background                    | `N/A`         | Changes the message list background. Accepts the same values as the CSS property [background](https://developer.mozilla.org/en-US/docs/Web/CSS/background) |
  | `guestBubbleBackgroundColor`    | `N/A`                                  | `N/A`         | Changes the guest's message bubble background color                                                                                                        |
  | `agentBubbleBackgroundColor`    | `N/A`                                  | `N/A`         | Changes the agent's message bubble background color                                                                                                        |
  | `hideGuestAvatar`               | `N/A`                                  | `false`       | Hides/shows the guest avatar                                                                                                                               |
  | `hideAgentAvatar`               | `N/A`                                  | `true`        | Hides/shows the agent avatar                                                                                                                               |

- ([#30924](https://github.com/RocketChat/Rocket.Chat/pull/30924)) chore: Refactor & Improve Livechat Widget API
  Refactors and adds better error handling to the widget's API calls
- ([#31268](https://github.com/RocketChat/Rocket.Chat/pull/31268)) Added new Livechat trigger action "Send message (external service)"

### Patch Changes

- ([#31663](https://github.com/RocketChat/Rocket.Chat/pull/31663)) Fixes issue causing the setDepartment Livechat API overriding some triggers conditions

- ([#31718](https://github.com/RocketChat/Rocket.Chat/pull/31718)) Allows the after-guest-registration trigger to run when starting a new chat after finishing a chat when the clear guest data when chat ended setting is set to false

- ([#32031](https://github.com/RocketChat/Rocket.Chat/pull/32031)) Fixes issue where the livechat offline form would render even when disabled

- ([#31752](https://github.com/RocketChat/Rocket.Chat/pull/31752)) fixed livechat UI blinking different colors when the chat is finished

- ([#31792](https://github.com/RocketChat/Rocket.Chat/pull/31792)) Fixes issue of the `setDepartment` Livechat API method not setting the store value properly (is was only setting on the guest object)

- <details><summary>Updated dependencies [5ad65ff3da]:</summary>
  - @rocket.chat/message-parser@0.31.29-rc.0
  - @rocket.chat/gazzodown@5.0.0-rc.0
  - @rocket.chat/random@1.2.2
  - @rocket.chat/ui-kit@0.33.0

  </details>

## 1.14.19

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.6

  </details>

## 1.14.18

### Patch Changes

- ([#31792](https://github.com/RocketChat/Rocket.Chat/pull/31792)) Fixes issue of the `setDepartment` Livechat API method not setting the store value properly (is was only setting on the guest object)

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.5

  </details>

## 1.14.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.4

  </details>

## 1.14.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.3

  </details>

## 1.14.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.2

  </details>

## 1.14.14

### Patch Changes

- ([#31752](https://github.com/RocketChat/Rocket.Chat/pull/31752)) fixed livechat UI blinking different colors when the chat is finished

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.1

  </details>

## 1.14.13

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- ([#31349](https://github.com/RocketChat/Rocket.Chat/pull/31349) by [@Subhojit-Dey1234](https://github.com/Subhojit-Dey1234)) feat: Implemented InlineCode handling in Bold, Italic and Strike

- ([#31454](https://github.com/RocketChat/Rocket.Chat/pull/31454)) Fixed an issue with translations that caused text containing special characters to be shown escaped on UI

- ([#31302](https://github.com/RocketChat/Rocket.Chat/pull/31302)) Fixed a problem that caused Livechat Widget registration page to ignore the `showOnRegistration` flag for departments, showing all items.

- <details><summary>Updated dependencies [b223cbde14, dbb08ef948]:</summary>
  - @rocket.chat/ui-kit@0.33.0
  - @rocket.chat/gazzodown@4.0.0
  - @rocket.chat/random@1.2.2

  </details>

## 1.14.13-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.0-rc.7

  </details>

## 1.14.13-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.0-rc.6

  </details>

## 1.14.13-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/gazzodown@4.0.0-rc.5

  </details>

## 1.14.13-rc.4

### Patch Changes

- @rocket.chat/gazzodown@4.0.0-rc.4

## 1.14.13-rc.3

### Patch Changes

- @rocket.chat/gazzodown@4.0.0-rc.3

## 1.14.13-rc.2

### Patch Changes

- @rocket.chat/gazzodown@4.0.0-rc.2

## 1.14.13-rc.1

### Patch Changes

- @rocket.chat/gazzodown@4.0.0-rc.1

## 1.14.13-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- dbb08ef948: feat: Implemented InlineCode handling in Bold, Italic and Strike
- bc28633c69: Fixed an issue with translations that caused text containing special characters to be shown escaped on UI
- 5d73947a4f: Fixed a problem that caused Livechat Widget registration page to ignore the `showOnRegistration` flag for departments, showing all items.
- Updated dependencies [b223cbde14]
- Updated dependencies [dbb08ef948]
  - @rocket.chat/ui-kit@0.33.0-rc.0
  - @rocket.chat/gazzodown@4.0.0-rc.0
  - @rocket.chat/random@1.2.2-rc.0

## 1.14.12

### Patch Changes

- @rocket.chat/gazzodown@3.0.3

## 1.14.11

### Patch Changes

- @rocket.chat/gazzodown@3.0.2

## 1.14.10

### Patch Changes

- @rocket.chat/gazzodown@3.0.1

## 1.14.9

### Patch Changes

- Updated dependencies [c2f337664e]
  - @rocket.chat/gazzodown@3.0.0

## 1.14.9-rc.12

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.19

## 1.14.9-rc.11

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.18

## 1.14.9-rc.10

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.17

## 1.14.9-rc.9

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.16

## 1.14.9-rc.8

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.15

## 1.14.9-rc.7

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.14

## 1.14.9-rc.6

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.13

## 1.14.9-rc.5

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.12

## 1.14.9-rc.4

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.11

## 1.14.9-rc.3

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.10

## 1.14.9-rc.2

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.9

## 1.14.9-rc.1

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.8

## 1.14.6-rc.7

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.7

## 1.14.6-rc.6

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.6

## 1.14.6-rc.5

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.5

## 1.14.6-rc.4

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.4

## 1.14.6-rc.3

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.3

## 1.14.6-rc.2

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.2

## 1.14.6-rc.1

### Patch Changes

- @rocket.chat/gazzodown@3.0.0-rc.1

## 1.14.6-rc.0

### Patch Changes

- Updated dependencies [c2f337664e]
  - @rocket.chat/gazzodown@3.0.0-rc.0

## 1.14.8

### Patch Changes

- d1c8e7ac13: Fixes reactivity issue with `registerGuest` Widget API Call, as well as other similar endpoint
  - @rocket.chat/gazzodown@2.0.8

## 1.14.7

### Patch Changes

- @rocket.chat/gazzodown@2.0.7

## 1.14.6

### Patch Changes

- @rocket.chat/gazzodown@2.0.6

## 1.14.5

### Patch Changes

- @rocket.chat/gazzodown@2.0.5

## 1.14.4

### Patch Changes

- @rocket.chat/gazzodown@2.0.4

## 1.14.3

### Patch Changes

- @rocket.chat/gazzodown@2.0.3

## 1.14.2

### Patch Changes

- @rocket.chat/gazzodown@2.0.2

## 1.14.1

### Patch Changes

- @rocket.chat/gazzodown@2.0.1

## 1.14.0

### Minor Changes

- 04fe492555: Added new Omnichannel's trigger condition "After starting a chat".

### Patch Changes

- 62a13ed97d: chore: (Livechat) Replace all `dangerouslySetInnerHTML` with `gazzodown`
- 817141dcab: fix: Issue caused by spaces in the `config.url` setting
- b8f3d5014f: Fixed the login page language switcher, now the component has a new look, is reactive and the language selection becomes concrete upon login in. Also changed the default language of the login page to be the browser language.
  - @rocket.chat/gazzodown@2.0.0
  - @rocket.chat/random@1.2.1

## 1.14.0-rc.5

### Patch Changes

- @rocket.chat/gazzodown@2.0.0-rc.5

## 1.14.0-rc.4

### Patch Changes

- @rocket.chat/gazzodown@2.0.0-rc.4

## 1.14.0-rc.3

### Patch Changes

- @rocket.chat/gazzodown@2.0.0-rc.3

## 1.14.0-rc.2

### Patch Changes

- @rocket.chat/gazzodown@2.0.0-rc.2

## 1.14.0-rc.1

### Patch Changes

- @rocket.chat/gazzodown@2.0.0-rc.1

## 1.14.0-rc.0

### Minor Changes

- 04fe492555: Added new Omnichannel's trigger condition "After starting a chat".

### Patch Changes

- 62a13ed97d: chore: (Livechat) Replace all `dangerouslySetInnerHTML` with `gazzodown`
- 817141dcab: fix: Issue caused by spaces in the `config.url` setting
- b8f3d5014f: Fixed the login page language switcher, now the component has a new look, is reactive and the language selection becomes concrete upon login in. Also changed the default language of the login page to be the browser language.
  - @rocket.chat/gazzodown@2.0.0-rc.0
  - @rocket.chat/random@1.2.1

## 1.13.4

### Patch Changes

- e006013e5f: chore: New Livechat SDK Implementation
- c0cb917f76: Fixes Livechat page-url triggers requiring CORS to access the parent url
- 33be8f16b9: Storybook adjustments, TypeScript migration, and minor fixes

## 1.13.4-rc.0

### Patch Changes

- e006013e5f: chore: New Livechat SDK Implementation
- c0cb917f76: Fixes Livechat page-url triggers requiring CORS to access the parent url
- 33be8f16b9: Storybook adjustments, TypeScript migration, and minor fixes
  All notable changes to this project will be documented in this file.
  This project adheres to [Semantic Versioning](http://semver.org/).

## 1.13.3 - 2022-04-20

[FIX] Translations sync with admin config (#713)
[FIX] Broken triggers (#712)
[FIX] setting e-mail validation to RFC regex as the standard (#709)

## 1.13.2 - 2022-04-18

[FIX] Sync import for i18next load (#710)

## 1.13.1 - 2022-04-08

bump version

## 1.13.0 - 2022-04-08

Chore: Update cd.yml (#704)
Chore: Replace a / b with math.div(a, b) on SCSS files (#702)
[IMPROVE] Centralized e-mail validation under a library function #693
[FIX] Fixes broken triggers. #695
[IMPROVE] Add TypeScript (#694)
[IMPROVE] Replace i18n package (#657)
[FIX] Prevent html rendering on messages (#701)

## 1.12.2 - 2022-03-29

[FIX] Revert: LoadConfig after registering guest #696

## 1.12.1 - 2022-03-08

[FIX] Making sure the 'hide agent info' hides the agent info even with department change. (#688)

## 1.12.0 - 2022-01-20

[NEW] Introduce Widget API method to manage Business Units (#677)
[IMPROVE] Update FA translations (#653)

## 1.11.2 - 2022-01-10

[FIX] IME not working properly #674

## 1.11.1 - 2021-12-30

[FIX] Hide Livechat if Omnichannel is disabled #671

## 1.11.0 - 2021-12-09

[NEW] Introduce clearLocalStorageWhenChatEnded setting logic (#666)
[IMPROVE] Change logic to generate token on Live Chat (#667)

## 1.10.0 - 2021-11-22

[NEW] Audio and Video calling in Livechat using WebRTC (#646)
[FIX] LoadConfig after registering guest (#640)
[FIX] Body styles getting overridden (#660)

## 1.9.6 - 2021-10-20

[FIX] 'Hide agent info' not working on system message (#651)
[FIX] Issues on Custom Livechat messages (#648)

## 1.9.5 - 2021-09-14

[IMPROVE] Readme enhancements (#557)
[IMPROVE] Swedish Translations (#573)
[FIX] Escaping HTML on paste/drop Text (#471)
[IMPROVE] Spanish translations (#370)
[IMPROVE] Russian translations (#644)
[IMPROVE] Add cookie to identify widget calls (#645)

## 1.9.4 - 2021-08-19

[FIX] Iframe overlay (#631)
[IMPROVE] German informal translation (#622)
[FIX] Translation error on department (#632)
[IMPROVE] Open links in another tab on Livechat widget (#610)
[IMPROVE] Dutch Translations (#601)

## 1.9.3 - 2021-04-21

[FIX] sound notification on/off (#567)
[FIX] Invalid font size for hiragana and katakana (#559)

## 1.9.2 - 2021-04-13

bump version

## 1.9.1 - 2021-04-12

[CHORE] Circle CI to github actions #577
[CHORE] Remove circle CI #580

## 1.9.0 - 2021-03-22

[FIX] Add sanitizer to prevent XSS attacks
[FIX] Wrong Hebrew word הדועה to הודעה #556
[IMPROVE] add hover effect #566

## 1.8.0 - 2021-02-20

[IMPROVE] Flow of the widget registration form (#425)
[IMPROVE] System messages style (#554)
[FEATURE] New trigger messages style (#553)
[NEW] Display transfer history messages (#328)
[FIX] Registration form is no longer validating mandatory custom fields. (#550)

## 1.7.6 - 2020-11-07

[FIX] Livechat window cannot be restored in popout mode (#529)
[FIX] Visitor's messages are not aligned properly on Mozilla Firefox (#530)

## 1.7.5 - 2020-10-25

[FIX] Add zh.json missing translations (#478)
[FIX] Rendering emojis before transform markdown into HTML. (#522)
[FIX] UIKit ActionsBlock layout for smaller screen devices (#479)
[FIX] Emoji picker not rendering (#519)
[FIX] Scroll issues on Safari (#503)
[FIX] Support Webpack relative output path (#521)

## 1.7.4 - 2020-09-18

- [FIX] Select input field not working issue (#481)
- [FIX] Invisible div on top of page (#496)

## 1.7.3 - 2020-09-09

bump version

## 1.7.2 - 2020-09-09

- [FIX] IE11 Support (#492)

## 1.7.1 - 2020-08-28

- [FIX] UiKit interation using header as autorization (#483)
- [FIX] Transpile widget.js with Babel

## 1.7.0 - 2020-08-21

- [NEW] UiKit support (#474)
- [CHORE] Loki visual tests (#459)
- [IMPROVE] Translate to spanish (#413)
- [NEW] Message character limit feature (#443)
- [IMPROVE] Preact X (#457)
- [NEW] Add Emoji rendering support (#412)

## 1.6.0 - 2020-06-29

- [FIX] Improve the transcript request process. (#419)
- [FIX] Start chat disable with handler validate error (#432)
- [FIX] Loading should be flase when department switched is confirmed (#… …
- [FIX] Widget playing multiple sound notifications(Multiple tabs) (#435)
- [NEW] Translate to japanese
- [NEW] Translate i18n to Czech
- [NEW] Update fr.json
- [NEW] Translate to japanese

## 1.5.0 - 2020-05-20

- [NEW] Support Registration Form custom fields (#407) …
- [NEW] Translated to Hebrew (#348)
- [NEW] Update es.json (#357)
- [NEW] Russian translation (#359)
- [FIX] Dutch translations (#391)
- [IMPROVE] Update ro.json (397)
- [FIX] Dutch translations

## 1.4.0 - 2020-03-19

- [NEW] Add new API method the set the default Agent before chatting (#383)
- [NEW] Keep trigger messages after the conversation starts. (#384)
- [NEW] Widget API Methods (#381)
- [FIX] Livechat guest avatar using name instead of username (#380)

## 1.3.1 - 2020-02-12

- [FIX] Add Cross-tab communication on the same origin (#364)
- [FIX] Corrected German title for finished chat (#363)
- [FIX] Update polish translation (#324)

## 1.3.0 - 2019-12-12

- [NEW] Add Service Offline callback (#341)
- [NEW] Persian translation (#330)
- [NEW] French translation (#323)
- [NEW] Show/Hide Agent information (#279)
- [FIX] Fix date-fns (#340) (#320) (#315) (#314)

## 1.2.5 - 2019-10-16

- [FIX] date-nfs format usage (#315)

## 1.2.4 - 2019-10-16

- [FIX] date-nfs format usage (#314)

## 1.2.3 - 2019-10-15

- [FIX] date-fns usage (#312)

## 1.2.2 - 2019-10-15

- [FIX] API method calls

## 1.2.1 - 2019-10-14

- [CHORE] fix gh-publish (#306)
- [NEW] Add setting to display a custom chat finished text (#305)

## 1.2.0 - 2019-10-14

- [IMPROVE] Preact X (#302)
- Completed italian translation (#301)
- [FIX] Support Webpack relative output path (#292)
- [FIX] Registration Form changes not being detected (#300)

## 1.1.6 - 2019-08-17

- Publish correct package on npm

## 1.1.5 - 2019-08-17

- Publish correct package on npm

## 1.1.4 - 2019-08-13

- Update the SDK dependency to the latest alpha version(29) (#276)

## 1.1.3 - 2019-08-09

- [FIX] package.json files to /build (#273)
- [FIX] Make message markdown links open externally (#272)

## 1.1.2 - 2019-08-08

- [FIX] App.init until sdk.connect returns (#269);

## 1.1.1 - 2019-08-07

- [IMPROVE] German translations (#264)
- [FIX] remove version from publicPath (#266)

## 1.1.0 - 2019-07-24

- [CHORE] Code base maintenance
- [FIX] Sends the navigation history even when there is no room created
- [FIX] Auto reconnect when current connection closes
- [IMPROVE] German translation
- [NEW] Added two new API events
- [RFR] Improve French translation

## 1.0.0 - 2019-03-13

- Release Livechat client as a community feature

## 0.0.1-1 - 2019-03-12

- Initial release
