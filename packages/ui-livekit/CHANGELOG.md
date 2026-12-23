# @rocket.chat/ui-livekit

## 3.0.0-rc.0

### Minor Changes

- ([#42724](https://github.com/RocketChat/Rocket.Chat/pull/42724)) Adds native video calls in Matrix-federated rooms: with `Federation_Service_MatrixRTC_Enabled` on, members of every homeserver in the room join the same call, each publishing on their own server's LiveKit, and Rocket.Chat and Element Call users see and hear each other, including raised hands and reactions

- ([#44284](https://github.com/RocketChat/Rocket.Chat/pull/44284)) Adds audio to screen sharing in native video calls: the audio the browser's picker lets through is shared with the screen, and the sharer can mute it from their own screen

- ([#44429](https://github.com/RocketChat/Rocket.Chat/pull/44429)) Adds drawing over a shared screen in native video calls: whoever shares can annotate their own screen with a pen, shapes and an eraser, and everyone in the call sees the drawing over that screen

- ([#43783](https://github.com/RocketChat/Rocket.Chat/pull/43783)) Adds background effects to native video calls: blur at three strengths, preset pictures and pictures of your own, chosen in a backgrounds panel before joining or during the call, and remembered for your next call. While an effect is chosen, the camera never goes out without it unless you agree.

- ([#44285](https://github.com/RocketChat/Rocket.Chat/pull/44285)) Adds keyboard shortcuts to the video conference window. In every call: show or hide the chat (`Ctrl + Alt + C`) and the participants (`Ctrl + Alt + P`). In calls that run in the window (LiveKit): mute or unmute the microphone (`Ctrl/⌘ + D`), turn the camera on or off (`Ctrl/⌘ + E`), raise or lower the hand (`Ctrl + Alt + H`), and push to talk by holding `Space` once it is turned on in the microphone menu. `Shift + ?` lists them in the window.

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, e46db81c67fff5b1f1c6d16ea6654845a022a6b5, 5ce096236dc797e68367d426f381c7ed44a64d5d, 63dbf897f5096504b93d22acdce031233f2084b9, 3e4ae5c19f4e1013185d9da408d012f1cb865d0b, 746fc6fe81a3e3654fac431b15871b41ce9b179c, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, 2ae248036502e86bba296913951b20db399952cb, 22423b65f814b0e006325f8ffea920c642c913c6, 6501c358db3a075e7f373cab068b2ff9216b619e, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 137683dedb5bbd72bc75cf1fa73f70ef351ba23c, f88f985cd19bca846270ca2542fd5fa105899139, a7265e759488a42290c2b8face50d40e599b8651, 65872262bb2e868a9bdfe522d01e6774b4cca308, e690f68134611b02d61190aed0463ed1f4539c2a, 389c132b4d3a3a27ce0bee37945a4b6406638b35, 4c18bdc30a70cd2e9898f2c5d4d288cf01108a09, 54acc30540137cabee6079ae7b19e856e44f796e, dc1cf46b4ad9fc3ca2535ce9d9c9c662232a5d65, 222e1d6062e1489fd241fed1d27c90e5e30eb93c, bd14d29f333dd9914091198b5c8456752c3e07e6, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, 7d61a56752bf5cef502d036ad1558343bf1cfc08, 21c641fc23169830ff923a19268b1d896208a46d]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/ui-conference@5.0.0-rc.0
  - @rocket.chat/ui-media@3.0.0-rc.0
  - @rocket.chat/ui-contexts@38.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.45.0-rc.0
  - @rocket.chat/ui-client@38.0.0-rc.0
  - @rocket.chat/ui-video-conf@38.0.0-rc.0

  </details>

## 2.0.0

### Patch Changes

- <details><summary>Updated dependencies [c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, 10e0083ef0f1d9fee35c51400c0a450cd42ac5d0, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/ui-client@37.0.0
  - @rocket.chat/ui-conference@4.0.0
  - @rocket.chat/ui-contexts@37.0.0
  - @rocket.chat/ui-media@2.0.0
  - @rocket.chat/ui-video-conf@37.0.0
  - @rocket.chat/fuselage-hooks@0.44.1

  </details>

## 2.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, 10e0083ef0f1d9fee35c51400c0a450cd42ac5d0, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/ui-client@37.0.0-rc.0
  - @rocket.chat/ui-conference@4.0.0-rc.0
  - @rocket.chat/ui-contexts@37.0.0-rc.0
  - @rocket.chat/ui-media@2.0.0-rc.0
  - @rocket.chat/ui-video-conf@37.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.1-rc.0

  </details>

## 1.0.0

### Minor Changes

- ([#43215](https://github.com/RocketChat/Rocket.Chat/pull/43215)) Adds a noise cancellation choice to the microphone menus of native LiveKit calls: off, the browser's own filter (the default), or RNNoise running on the device to also remove typing and background noise. The workspace serves RNNoise itself, so clients never fetch it from a third party.

- ([#42443](https://github.com/RocketChat/Rocket.Chat/pull/42443)) Adds optional call features to LiveKit video conference calls:
  - A notice and a reminder tone when speaking while muted, a chime when someone joins a small call, and live voice activity on the microphone button, the members list and each tile
  - A video quality choice (Auto, 1080p, 720p, 360p, 180p) in the preflight and in-call camera menus
  - Spotlight and sidebar layouts, active-speaker detection, and shared screens featured on the stage
  - A "Connection info" panel with connection, bandwidth and per-participant stats
  - Reactions, raised hands, and requests to mute other participants

### Patch Changes

- <details><summary>Updated dependencies [53bf8feb0c2075ee243d90c42ca2934098b93709, 5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 94394ff8f1775d6ca9cf3aba770ea219721ba576, 588311c49bfce08e7106e7c0bb32741334fa5321, 467d8139d2bf33f23f5792fa364bf16c65a24bda, c637a035450ca2241bb04692f276921592e513f6, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, f5e483d062fed3e13b07ffd200ba5f04a88a4370, 05bbcccf3779fe8df3c96c6d80c4ce0d56bf6e9c, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, daa677895dad92d6aab1e84a09f190efd2755ef9, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 05e9b38a001919252360351f0bc3e46cc990a6ac, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/ui-contexts@36.0.0
  - @rocket.chat/ui-client@36.0.0
  - @rocket.chat/fuselage-hooks@0.44.0
  - @rocket.chat/ui-conference@3.0.0
  - @rocket.chat/ui-media@1.0.0
  - @rocket.chat/ui-video-conf@36.0.0

  </details>

## 1.0.0-rc.1

### Minor Changes

- ([#43215](https://github.com/RocketChat/Rocket.Chat/pull/43215)) Adds a noise cancellation choice to the microphone menus of native LiveKit calls: off, the browser's own filter (the default), or RNNoise running on the device to also remove typing and background noise. The workspace serves RNNoise itself, so clients never fetch it from a third party.

### Patch Changes

- <details><summary>Updated dependencies [467d8139d2bf33f23f5792fa364bf16c65a24bda]:</summary>
  - @rocket.chat/ui-conference@3.0.0-rc.1

  </details>

## 1.0.0-rc.0

### Minor Changes

- ([#42443](https://github.com/RocketChat/Rocket.Chat/pull/42443)) Adds optional call features to LiveKit video conference calls:
  - A notice and a reminder tone when speaking while muted, a chime when someone joins a small call, and live voice activity on the microphone button, the members list and each tile
  - A video quality choice (Auto, 1080p, 720p, 360p, 180p) in the preflight and in-call camera menus
  - Spotlight and sidebar layouts, active-speaker detection, and shared screens featured on the stage
  - A "Connection info" panel with connection, bandwidth and per-participant stats
  - Reactions, raised hands, and requests to mute other participants

### Patch Changes

- <details><summary>Updated dependencies [53bf8feb0c2075ee243d90c42ca2934098b93709, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 94394ff8f1775d6ca9cf3aba770ea219721ba576, 588311c49bfce08e7106e7c0bb32741334fa5321, c637a035450ca2241bb04692f276921592e513f6, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, f5e483d062fed3e13b07ffd200ba5f04a88a4370, 05bbcccf3779fe8df3c96c6d80c4ce0d56bf6e9c, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, daa677895dad92d6aab1e84a09f190efd2755ef9, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 05e9b38a001919252360351f0bc3e46cc990a6ac, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/ui-contexts@36.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.0-rc.0
  - @rocket.chat/ui-client@36.0.0-rc.0
  - @rocket.chat/ui-conference@3.0.0-rc.0
  - @rocket.chat/ui-media@1.0.0-rc.0
  - @rocket.chat/ui-video-conf@36.0.0-rc.0

  </details>
