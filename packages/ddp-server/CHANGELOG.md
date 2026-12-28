# @rocket.chat/ddp-server

## 0.0.4-rc.0

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- ([#44067](https://github.com/RocketChat/Rocket.Chat/pull/44067)) refactor: replace ejson.js with optimized EJSON stringify/parse in DDP codec and Moleculer serializer

- ([#44304](https://github.com/RocketChat/Rocket.Chat/pull/44304)) Fixes users who stayed offline while their connection was still open, after the server lost the record of that connection

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 5ce096236dc797e68367d426f381c7ed44a64d5d, 252b9da97dfcb86847cfc89979082fa1859cd4aa, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 65872262bb2e868a9bdfe522d01e6774b4cca308, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, 21c641fc23169830ff923a19268b1d896208a46d]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/tools@0.6.1-rc.0
  - @rocket.chat/core-services@1.2.0-rc.0
  - @rocket.chat/ddp-client@3.1.0-rc.0
  - @rocket.chat/streamer@0.2.0-rc.0

  </details>

## 0.0.3

### Patch Changes

- ([#44592](https://github.com/RocketChat/Rocket.Chat/pull/44592) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes users who stayed offline while their connection was still open, after the server lost the record of that connection

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@9.1.1

  </details>

## 0.0.2

### Patch Changes

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 46cba6391140d334aecbe764a0fc3341feb27ce9, 07a59105db13500e0270a6cf317a7d99acd20f65, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/core-services@1.1.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/ddp-client@3.0.0
  - @rocket.chat/logger@1.0.3
  - @rocket.chat/streamer@0.1.3

  </details>

## 0.0.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 46cba6391140d334aecbe764a0fc3341feb27ce9, 07a59105db13500e0270a6cf317a7d99acd20f65, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/core-services@1.1.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/ddp-client@3.0.0-rc.0
  - @rocket.chat/streamer@0.1.3-rc.0
  - @rocket.chat/logger@1.0.3-rc.0

  </details>
