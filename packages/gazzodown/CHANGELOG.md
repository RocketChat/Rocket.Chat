# @rocket.chat/gazzodown

## 38.0.0-rc.0

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- ([#44555](https://github.com/RocketChat/Rocket.Chat/pull/44555)) Fixes the message search results showing no highlight for a `/pattern/flags` search and repeating part of the message text when the regular expression has groups

- ([#44522](https://github.com/RocketChat/Rocket.Chat/pull/44522)) Renders Markdown lists, quotes and headings with the Fuselage Markup components, so they look the same outside the message body

- ([#44577](https://github.com/RocketChat/Rocket.Chat/pull/44577)) Adds `MarkupTable`, `MarkupTableRow` and `MarkupTableCell`, on the web and in React Native, and renders Markdown tables with them on both: bordered cells, a shaded header row, every other row tinted, columns as wide as their content up to 324px, sideways scrolling when wider than the message, and 16px between a table and the text touching it (20px in React Native, where blocks already keep 4px apart)

- ([#44139](https://github.com/RocketChat/Rocket.Chat/pull/44139)) Fixes the thread reply preview showing a discussion's ID instead of its name when the reply mentions the discussion

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 326d4bd3842f4c2150fb945ef758e22a5994f4c0, 704b6bbb90ede761db95da99cb2fd56a918dc24d, c6ab45e3e01aab5e80c471874b78b4af388a75db, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 5ce096236dc797e68367d426f381c7ed44a64d5d, 3e4ae5c19f4e1013185d9da408d012f1cb865d0b, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 5a67fbef25e46a7102980f8b2eff446144ca7592, 5a67fbef25e46a7102980f8b2eff446144ca7592, 7bd48dbab6b31728011c069f2ff9016ad7443699, 5a67fbef25e46a7102980f8b2eff446144ca7592, 40a6b86ae6ead46c4d358befa6356cab4837574c, 9cbd30d603f6b08f23bfc1e92254c1833bf330f9, e4a10bb6d5c257728ef5068ccf9ec8733eed3dca, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 340ad0f12afa488d58c055994da85966acaf61ad, acee05d3c725be775d3a99bceb9b0ff8ac6e795e, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, 22423b65f814b0e006325f8ffea920c642c913c6, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6999db88a3ecb7005952f97f0dcefaa3ad68f518, a51d859fa065717ba5e20caee0eba10c0632e8ac, 63b538057163ed1af34956959d1f79f75d0a4874, 156b72d9770e97de49cae8427f4cf710f4f63474, 7bd48dbab6b31728011c069f2ff9016ad7443699, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 6501c358db3a075e7f373cab068b2ff9216b619e, 1af665c94c0394ac8e6b7d7c3c93a4f30ebe25e1, 2ae248036502e86bba296913951b20db399952cb, 6501c358db3a075e7f373cab068b2ff9216b619e, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 137683dedb5bbd72bc75cf1fa73f70ef351ba23c, ebf0e8bc27a4b9130f3428a5d1e9211d4afc7073, 76de24ff24d804e56ec89d66d0da3bb648e1833d, 704b6bbb90ede761db95da99cb2fd56a918dc24d, 6501c358db3a075e7f373cab068b2ff9216b619e, a160b43e7603f283d4dc98e4879ecba4e7a6a7ec, fdc395a869f436ab2a60c4cf6500736445617408, 83d27552e98cb956399df4afd3815aa6175c731f, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 65aaceefe4eb1104e2e72927df187d294b594d2a, a5a71884a76c79984bcfd91f90ca09c7428b844c, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, f88f985cd19bca846270ca2542fd5fa105899139, a5bedf40a77ef9cd0afd7d0672ff7a46bdd6ed54, 780264b9259638c85988ad820dde4d0901f67521, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, faa84602d0e568cf50ac28fa49942d37552099eb, 65872262bb2e868a9bdfe522d01e6774b4cca308, dc1cf46b4ad9fc3ca2535ce9d9c9c662232a5d65, f991bbe4e0ad1b10a444762115ab83c3a404eac6, ee40f086971ba0cb5e59dc6a824cc6d000657198, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, bd14d29f333dd9914091198b5c8456752c3e07e6, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 472e418956be74122052f18f5e6eac80131e8547, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, 7d61a56752bf5cef502d036ad1558343bf1cfc08, 21c641fc23169830ff923a19268b1d896208a46d, 326d4bd3842f4c2150fb945ef758e22a5994f4c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/fuselage@3.0.0-rc.0
  - @rocket.chat/fuselage-tokens@0.38.0-rc.0
  - @rocket.chat/ui-contexts@38.0.0-rc.0
  - @rocket.chat/ui-client@38.0.0-rc.0
  - @rocket.chat/message-parser@0.33.2-rc.0

  </details>

## 37.0.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, 46cba6391140d334aecbe764a0fc3341feb27ce9, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, b096d6a2fbdabccbabc62b03d662c45f68d2e076, 25a232e58bd49fa2cbad86f13a8e935c0a703170, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0
  - @rocket.chat/css-in-js@0.34.0
  - @rocket.chat/fuselage-tokens@0.37.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/message-parser@0.33.1
  - @rocket.chat/ui-client@37.0.0
  - @rocket.chat/ui-contexts@37.0.0
  - @rocket.chat/styled@0.35.0

  </details>

## 37.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, 46cba6391140d334aecbe764a0fc3341feb27ce9, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, b096d6a2fbdabccbabc62b03d662c45f68d2e076, 25a232e58bd49fa2cbad86f13a8e935c0a703170, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0-rc.0
  - @rocket.chat/css-in-js@0.34.0-rc.0
  - @rocket.chat/fuselage-tokens@0.37.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/message-parser@0.33.1-rc.0
  - @rocket.chat/ui-client@37.0.0-rc.0
  - @rocket.chat/ui-contexts@37.0.0-rc.0
  - @rocket.chat/styled@0.35.0-rc.0

  </details>

## 36.0.0

### Minor Changes

- ([#42510](https://github.com/RocketChat/Rocket.Chat/pull/42510)) Opens the user card by hovering a message author's name or avatar, or a user mention, and opens the full user info by clicking them or pressing Enter or Space on the author's name or a mention. A card opened by hover doesn't take focus from what the user is doing.

### Patch Changes

- ([#42686](https://github.com/RocketChat/Rocket.Chat/pull/42686)) Fixes indented list items being rendered as plain text instead of nested lists in messages

- ([#42722](https://github.com/RocketChat/Rocket.Chat/pull/42722)) Fixes the tooltip of links typed without a protocol (e.g. `test.com`) showing stray slashes (`////test.com`) instead of the full link address

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, c637a035450ca2241bb04692f276921592e513f6, c9aa43916295df79a799e53b8e09c58011991a97, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, 2d3331be63dde3449245963c33444dcb15fa8869, f5e483d062fed3e13b07ffd200ba5f04a88a4370, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, c9aa43916295df79a799e53b8e09c58011991a97, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 05e9b38a001919252360351f0bc3e46cc990a6ac, cd88334c72f7f2310706abc4d481a2712019e373, a39b03fe5c248079365162e31994e1dece63e7c2, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/fuselage@1.0.0
  - @rocket.chat/ui-contexts@36.0.0
  - @rocket.chat/ui-client@36.0.0
  - @rocket.chat/fuselage-tokens@0.36.0
  - @rocket.chat/message-parser@0.33.0
  - @rocket.chat/styled@0.34.2
  - @rocket.chat/css-in-js@0.33.3

  </details>

## 36.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies [5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4]:</summary>
  - @rocket.chat/fuselage@1.0.0-rc.1
  - @rocket.chat/ui-client@36.0.0-rc.1
  - @rocket.chat/core-typings@9.0.0-rc.3

  </details>

## 36.0.0-rc.0

### Minor Changes

- ([#42510](https://github.com/RocketChat/Rocket.Chat/pull/42510)) Opens the user card by hovering a message author's name or avatar, or a user mention, and opens the full user info by clicking them or pressing Enter or Space on the author's name or a mention. A card opened by hover doesn't take focus from what the user is doing.

### Patch Changes

- ([#42686](https://github.com/RocketChat/Rocket.Chat/pull/42686)) Fixes indented list items being rendered as plain text instead of nested lists in messages

- ([#42722](https://github.com/RocketChat/Rocket.Chat/pull/42722)) Fixes the tooltip of links typed without a protocol (e.g. `test.com`) showing stray slashes (`////test.com`) instead of the full link address

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, c637a035450ca2241bb04692f276921592e513f6, c9aa43916295df79a799e53b8e09c58011991a97, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, 2d3331be63dde3449245963c33444dcb15fa8869, f5e483d062fed3e13b07ffd200ba5f04a88a4370, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, c9aa43916295df79a799e53b8e09c58011991a97, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 05e9b38a001919252360351f0bc3e46cc990a6ac, cd88334c72f7f2310706abc4d481a2712019e373, a39b03fe5c248079365162e31994e1dece63e7c2, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/fuselage@1.0.0-rc.0
  - @rocket.chat/ui-contexts@36.0.0-rc.0
  - @rocket.chat/ui-client@36.0.0-rc.0
  - @rocket.chat/fuselage-tokens@0.36.0-rc.0
  - @rocket.chat/message-parser@0.33.0-rc.0
  - @rocket.chat/styled@0.34.2-rc.0
  - @rocket.chat/css-in-js@0.33.3-rc.0

  </details>

## 35.0.0

### Patch Changes

- <details><summary>Updated dependencies [eeca122b913518d2231f9d9568a10873705845ee, 639dcb1a2d2116eeb956c7dfc7890b48cbdf9782, 4be043d9356fd50d2e3e1b585008368f90e95505, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 6843a962e18a7c37986bc08e8a7cc9bbd8072b77, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525, e61b41d340e2722037de67551982fd70773d0617]:</summary>
  - @rocket.chat/ui-client@35.0.0
  - @rocket.chat/css-in-js@0.33.2
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/ui-contexts@35.0.0

  </details>

## 35.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [eeca122b913518d2231f9d9568a10873705845ee, 639dcb1a2d2116eeb956c7dfc7890b48cbdf9782, 4be043d9356fd50d2e3e1b585008368f90e95505, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 6843a962e18a7c37986bc08e8a7cc9bbd8072b77, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525, e61b41d340e2722037de67551982fd70773d0617]:</summary>
  - @rocket.chat/ui-client@35.0.0-rc.0
  - @rocket.chat/css-in-js@0.33.2-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/ui-contexts@35.0.0-rc.0

  </details>

## 34.0.0

### Patch Changes

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/ui-client@34.0.0
  - @rocket.chat/ui-contexts@34.0.0

  </details>

## 34.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/ui-client@34.0.0-rc.0
  - @rocket.chat/ui-contexts@34.0.0-rc.0

  </details>

## 33.0.0

### Minor Changes

- ([#41113](https://github.com/RocketChat/Rocket.Chat/pull/41113)) Adds support for horizontal rules (thematic breaks) in the message parser. A line of 3 or more contiguous dashes (`---`, with nothing else on the line) is parsed into a new `HORIZONTAL_RULE` block node and rendered with Fuselage's `Divider`. The node carries an optional `fallback` — a `[start, end]` offset span into the original source — so renderers without horizontal-rule support can slice the source to show the raw markup instead of dropping it, without duplicating the text into the AST. Only `-` is accepted: CommonMark also allows `*` and `_`, but those collide with emphasis and with censored words (bad-words masks a term as a run of `*`), so a bare `***` / `_______` line stays text/emphasis instead of becoming a divider.

- ([#41109](https://github.com/RocketChat/Rocket.Chat/pull/41109)) Adds GFM-style table support to the message parser and renders it in gazzodown.

  Parser: tables require a leading and trailing pipe on every row, support column alignment via the delimiter row (`:---`, `:--:`, `---:`), and allow inline markup inside cells (a literal pipe must be escaped as `\|`). New `TABLE`, `TABLE_ROW`, and `TABLE_CELL` AST nodes are emitted. The `TABLE` node also carries an optional `fallback` — a `[start, end]` offset span into the original source — so renderers without table support can slice the source to show the raw markup instead of dropping it, without duplicating the text into the AST.

  Rendering: gazzodown renders these tables using Fuselage's `Table` components with per-column alignment, and shows a compact single-row preview of the table header in message previews.

### Patch Changes

- ([#41110](https://github.com/RocketChat/Rocket.Chat/pull/41110)) Degrades blocks without a dedicated renderer to their raw markup instead of dropping them. When a block carries a `fallback` `[start, end]` offset span, `Markup`/`PreviewMarkup` slice the original message source (passed via the new optional `source` prop) and render that text. This avoids duplicating the markup into the AST while keeping unsupported blocks visible.

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, eec6083bb88f0caa1bd0de28b93b926a11c17507, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, adc15707128bc3fbe1ccd1cd57e9d30a702fa6ca, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 4117a1d3fb07905e8c9488a96f368747b48d528e, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, e5da5d016948c9bb5cfd784a65396e08e61264c4, 70c0ff0967cc50144dba4971fc7c3f3e996264a3]:</summary>
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/message-parser@0.32.0
  - @rocket.chat/ui-client@33.0.0
  - @rocket.chat/ui-contexts@33.0.0

  </details>

## 33.0.0-rc.0

### Minor Changes

- ([#41113](https://github.com/RocketChat/Rocket.Chat/pull/41113)) Adds support for horizontal rules (thematic breaks) in the message parser. A line of 3 or more contiguous dashes (`---`, with nothing else on the line) is parsed into a new `HORIZONTAL_RULE` block node and rendered with Fuselage's `Divider`. The node carries an optional `fallback` — a `[start, end]` offset span into the original source — so renderers without horizontal-rule support can slice the source to show the raw markup instead of dropping it, without duplicating the text into the AST. Only `-` is accepted: CommonMark also allows `*` and `_`, but those collide with emphasis and with censored words (bad-words masks a term as a run of `*`), so a bare `***` / `_______` line stays text/emphasis instead of becoming a divider.

- ([#41109](https://github.com/RocketChat/Rocket.Chat/pull/41109)) Adds GFM-style table support to the message parser and renders it in gazzodown.

  Parser: tables require a leading and trailing pipe on every row, support column alignment via the delimiter row (`:---`, `:--:`, `---:`), and allow inline markup inside cells (a literal pipe must be escaped as `\|`). New `TABLE`, `TABLE_ROW`, and `TABLE_CELL` AST nodes are emitted. The `TABLE` node also carries an optional `fallback` — a `[start, end]` offset span into the original source — so renderers without table support can slice the source to show the raw markup instead of dropping it, without duplicating the text into the AST.

  Rendering: gazzodown renders these tables using Fuselage's `Table` components with per-column alignment, and shows a compact single-row preview of the table header in message previews.

### Patch Changes

- ([#41110](https://github.com/RocketChat/Rocket.Chat/pull/41110)) Degrades blocks without a dedicated renderer to their raw markup instead of dropping them. When a block carries a `fallback` `[start, end]` offset span, `Markup`/`PreviewMarkup` slice the original message source (passed via the new optional `source` prop) and render that text. This avoids duplicating the markup into the AST while keeping unsupported blocks visible.

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, eec6083bb88f0caa1bd0de28b93b926a11c17507, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, adc15707128bc3fbe1ccd1cd57e9d30a702fa6ca, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 4117a1d3fb07905e8c9488a96f368747b48d528e, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, e5da5d016948c9bb5cfd784a65396e08e61264c4, 70c0ff0967cc50144dba4971fc7c3f3e996264a3]:</summary>
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/message-parser@0.32.0-rc.0
  - @rocket.chat/ui-client@33.0.0-rc.0
  - @rocket.chat/ui-contexts@33.0.0-rc.0

  </details>

## 32.0.0

### Patch Changes

- <details><summary>Updated dependencies [7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/ui-client@32.0.0
  - @rocket.chat/ui-contexts@32.0.0

  </details>

## 32.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/ui-contexts@32.0.0-rc.0
  - @rocket.chat/ui-client@32.0.0-rc.0

  </details>

## 31.0.0

### Patch Changes

- ([#40420](https://github.com/RocketChat/Rocket.Chat/pull/40420)) Fixes Insert Timestamp relative time preview not updating on input changes and losing the user's locale after the first refresh tick.

- ([#40613](https://github.com/RocketChat/Rocket.Chat/pull/40613)) Sanitizes image URLs in rendered messages to block `javascript:`, `data:`, and `vbscript:` schemes — matching the protection already applied to markdown links. Defense-in-depth against XSS via crafted markdown like `![label](javascript:...)`.

- <details><summary>Updated dependencies [fac64728505b312d5da786e92d3134450ce4a7c1, 12897e25d0dc25b7373f5264d38f38a5a7444257]:</summary>
  - @rocket.chat/ui-client@31.0.0
  - @rocket.chat/core-typings@8.5.0
  - @rocket.chat/ui-contexts@31.0.0

  </details>

## 31.0.0-rc.0

### Patch Changes

- ([#40420](https://github.com/RocketChat/Rocket.Chat/pull/40420)) Fixes Insert Timestamp relative time preview not updating on input changes and losing the user's locale after the first refresh tick.

- ([#40613](https://github.com/RocketChat/Rocket.Chat/pull/40613)) Sanitizes image URLs in rendered messages to block `javascript:`, `data:`, and `vbscript:` schemes — matching the protection already applied to markdown links. Defense-in-depth against XSS via crafted markdown like `![label](javascript:...)`.

- <details><summary>Updated dependencies [ae9f740d6af20557eac61b4af902c868b4132b49, fac64728505b312d5da786e92d3134450ce4a7c1, 12897e25d0dc25b7373f5264d38f38a5a7444257]:</summary>
  - @rocket.chat/core-typings@8.5.0-rc.0
  - @rocket.chat/ui-client@31.0.0-rc.0
  - @rocket.chat/ui-contexts@31.0.0-rc.0

  </details>

## 30.0.0

### Patch Changes

- <details><summary>Updated dependencies [53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 543b6c8cbde0d084a3a923acf4845b68db80206a, 278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/message-parser@0.31.36
  - @rocket.chat/ui-client@30.0.0
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/ui-contexts@30.0.0

  </details>

## 30.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/ui-client@30.0.0-rc.2
  - @rocket.chat/ui-contexts@30.0.0-rc.2

  </details>

## 30.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@30.0.0-rc.1
  - @rocket.chat/ui-client@30.0.0-rc.1
  - @rocket.chat/core-typings@8.4.0-rc.1

  </details>

## 29.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/ui-client@29.0.2
  - @rocket.chat/ui-contexts@29.0.2

  </details>

## 29.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/ui-client@29.0.1
  - @rocket.chat/ui-contexts@29.0.1

  </details>

## 30.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 543b6c8cbde0d084a3a923acf4845b68db80206a, 278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/message-parser@0.31.36-rc.0
  - @rocket.chat/ui-client@30.0.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/ui-contexts@30.0.0-rc.0

  </details>

## 29.0.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [d1bf2cc675e80403659d388a1fbbdc6f73889dad, 02b1e6e6a184850d21e335077ca30382a1c7a66b, 9a70095296dbf516b0113a9a65e09f25137b2eaf, 539659af22bc19880eda047dfc0b152472ccb65c, b1b1d6ccd81c90d231a7e594f834965c6e5f4fae, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 43d0cfc6a70e8a31d5f3d24162216dae6b07efdd, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/message-parser@0.31.35
  - @rocket.chat/core-typings@8.3.0
  - @rocket.chat/ui-contexts@29.0.0
  - @rocket.chat/ui-client@29.0.0

  </details>

## 29.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/ui-client@29.0.0-rc.4
  - @rocket.chat/ui-contexts@29.0.0-rc.4

  </details>

## 29.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/ui-client@29.0.0-rc.3
  - @rocket.chat/ui-contexts@29.0.0-rc.3

  </details>

## 29.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/ui-client@29.0.0-rc.2
  - @rocket.chat/ui-contexts@29.0.0-rc.2

  </details>

## 29.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/ui-client@29.0.0-rc.1
  - @rocket.chat/ui-contexts@29.0.0-rc.1

  </details>

## 29.0.0-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [d1bf2cc675e80403659d388a1fbbdc6f73889dad, 02b1e6e6a184850d21e335077ca30382a1c7a66b, 9a70095296dbf516b0113a9a65e09f25137b2eaf, 539659af22bc19880eda047dfc0b152472ccb65c, b1b1d6ccd81c90d231a7e594f834965c6e5f4fae, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 43d0cfc6a70e8a31d5f3d24162216dae6b07efdd, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/message-parser@0.31.35-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0
  - @rocket.chat/ui-contexts@29.0.0-rc.0
  - @rocket.chat/ui-client@29.0.0-rc.0

  </details>

## 28.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/ui-client@28.0.1
  - @rocket.chat/ui-contexts@28.0.1

  </details>

## 28.0.0

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, 098f0a7467332f10a7bea5d435ae2ca3b5431fc9, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 562d5ce6ad8afc67bef61e91939f8c21c4501610]:</summary>
  - @rocket.chat/core-typings@8.2.0
  - @rocket.chat/message-parser@0.31.34
  - @rocket.chat/ui-client@28.0.0
  - @rocket.chat/ui-contexts@28.0.0

  </details>

## 28.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/ui-client@28.0.0-rc.2
  - @rocket.chat/ui-contexts@28.0.0-rc.2

  </details>

## 28.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/ui-client@28.0.0-rc.1
  - @rocket.chat/ui-contexts@28.0.0-rc.1

  </details>

## 28.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, 098f0a7467332f10a7bea5d435ae2ca3b5431fc9, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 562d5ce6ad8afc67bef61e91939f8c21c4501610]:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.0
  - @rocket.chat/message-parser@0.31.34-rc.0
  - @rocket.chat/ui-client@28.0.0-rc.0
  - @rocket.chat/ui-contexts@28.0.0-rc.0

  </details>

## 27.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/ui-client@27.0.1
  - @rocket.chat/ui-contexts@27.0.1

  </details>

## 27.0.0

### Patch Changes

- <details><summary>Updated dependencies [00b36c5a59fb45573f72c5409735238a817ff5ca, 719b85aa769fed231d0455bdd60f28867ceecfbe, bed615ef323d4018f779cda013255ac9147e4cde, 6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/ui-client@27.0.0
  - @rocket.chat/message-parser@0.31.33
  - @rocket.chat/core-typings@8.1.0
  - @rocket.chat/ui-contexts@27.0.0

  </details>

## 27.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies [bed615ef323d4018f779cda013255ac9147e4cde]:</summary>
  - @rocket.chat/message-parser@0.31.33-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/ui-client@27.0.0-rc.2
  - @rocket.chat/ui-contexts@27.0.0-rc.2

  </details>

## 27.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@27.0.0-rc.1
  - @rocket.chat/ui-client@27.0.0-rc.1
  - @rocket.chat/core-typings@8.1.0-rc.1
  </details>

## 27.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [00b36c5a59fb45573f72c5409735238a817ff5ca, 719b85aa769fed231d0455bdd60f28867ceecfbe, 6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/ui-client@27.0.0-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.0
  - @rocket.chat/ui-contexts@27.0.0-rc.0

  </details>

## 26.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@8.0.1
  - @rocket.chat/ui-client@26.0.1
  - @rocket.chat/ui-contexts@26.0.1
  </details>

## 26.0.0

### Major Changes

- ([#36976](https://github.com/RocketChat/Rocket.Chat/pull/36976)) Promotes Timestamp Parser from preview state to stable

### Patch Changes

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 0c0258604632342f42fc36cabac2d6cfe0e477c4, ac11ea05ffadeca978c794ff38d5199d9acb2c29, bd5edfc2993c93bd77f42dcd30d38b57eeb50481, ddc935727e9a7275813006d9dcaa7fe866610844, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 611e4cdfa04849416a58071646b853b95e9b817b, 55dc368f3f679e93bffb9f04efe3944832cf3336]:</summary>
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/ui-contexts@26.0.0
  - @rocket.chat/ui-client@26.0.0

  </details>

## 26.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/ui-client@26.0.0-rc.5
  - @rocket.chat/ui-contexts@26.0.0-rc.5

  </details>

## 26.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/ui-client@26.0.0-rc.4
  - @rocket.chat/ui-contexts@26.0.0-rc.4

  </details>

## 26.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@26.0.0-rc.3
  - @rocket.chat/ui-client@26.0.0-rc.3
  - @rocket.chat/core-typings@8.0.0-rc.3

  </details>

## 26.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/ui-client@26.0.0-rc.2
  - @rocket.chat/ui-contexts@26.0.0-rc.2

  </details>

## 26.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/ui-client@26.0.0-rc.1
  - @rocket.chat/ui-contexts@26.0.0-rc.1

  </details>

## 26.0.0-rc.0

### Major Changes

- ([#36976](https://github.com/RocketChat/Rocket.Chat/pull/36976)) Promotes Timestamp Parser from preview state to stable

### Patch Changes

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 0c0258604632342f42fc36cabac2d6cfe0e477c4, ac11ea05ffadeca978c794ff38d5199d9acb2c29, bd5edfc2993c93bd77f42dcd30d38b57eeb50481, ddc935727e9a7275813006d9dcaa7fe866610844, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 611e4cdfa04849416a58071646b853b95e9b817b, 55dc368f3f679e93bffb9f04efe3944832cf3336]:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/ui-contexts@26.0.0-rc.0
  - @rocket.chat/ui-client@26.0.0-rc.0

  </details>

## 25.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/ui-client@25.0.2
  - @rocket.chat/ui-contexts@25.0.2

  </details>

## 25.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/ui-client@25.0.1
  - @rocket.chat/ui-contexts@25.0.1

  </details>

## 25.0.0

### Patch Changes

- <details><summary>Updated dependencies [31ab78f0d4648b2ba99513ffce737d52ee34fe7f, 150efb9d3c1a72a16bb9fe5fc4fc97fc441172d0, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 99255057f27b9d854a89da815681a03d0776f846, 65fbcbed9f64004b953dd9d4182b3fccb8147339]:</summary>
  - @rocket.chat/ui-client@25.0.0
  - @rocket.chat/ui-contexts@25.0.0
  - @rocket.chat/core-typings@7.13.0

  </details>

## 25.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/ui-client@25.0.0-rc.2
  - @rocket.chat/ui-contexts@25.0.0-rc.2

  </details>

## 25.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/ui-client@25.0.0-rc.1
  - @rocket.chat/ui-contexts@25.0.0-rc.1
  </details>

## 25.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [31ab78f0d4648b2ba99513ffce737d52ee34fe7f, 150efb9d3c1a72a16bb9fe5fc4fc97fc441172d0, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 99255057f27b9d854a89da815681a03d0776f846, 65fbcbed9f64004b953dd9d4182b3fccb8147339]:</summary>
  - @rocket.chat/ui-client@25.0.0-rc.0
  - @rocket.chat/ui-contexts@25.0.0-rc.0
  - @rocket.chat/core-typings@7.13.0-rc.0

  </details>

## 24.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/ui-client@24.0.2
  - @rocket.chat/ui-contexts@24.0.2
  </details>

## 24.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.1
  - @rocket.chat/ui-client@24.0.1
  - @rocket.chat/ui-contexts@24.0.1

  </details>

## 24.0.0

### Patch Changes

- <details><summary>Updated dependencies [085d6536d23fe5cc293fec2f1454eb7442e8c7f4, a25e88c06cafdbe3baf7a40e3bffe3aed5a81cf6, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/ui-client@24.0.0
  - @rocket.chat/ui-contexts@24.0.0
  - @rocket.chat/core-typings@7.12.0

  </details>

## 24.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/ui-client@24.0.0-rc.4
  - @rocket.chat/ui-contexts@24.0.0-rc.4

  </details>

## 24.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/ui-client@24.0.0-rc.3
  - @rocket.chat/ui-contexts@24.0.0-rc.3

  </details>

## 24.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/ui-client@24.0.0-rc.2
  - @rocket.chat/ui-contexts@24.0.0-rc.2

  </details>

## 24.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/ui-client@24.0.0-rc.1
  - @rocket.chat/ui-contexts@24.0.0-rc.1

  </details>

## 24.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [085d6536d23fe5cc293fec2f1454eb7442e8c7f4, a25e88c06cafdbe3baf7a40e3bffe3aed5a81cf6, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/ui-client@24.0.0-rc.0
  - @rocket.chat/ui-contexts@24.0.0-rc.0
  - @rocket.chat/core-typings@7.12.0-rc.0

  </details>

## 23.0.0

### Patch Changes

- ([#36723](https://github.com/RocketChat/Rocket.Chat/pull/36723) by [@tiagoevanp](https://github.com/tiagoevanp)) Fixes search by name in custom emojis list, by adding a correct parameter to the endpoint `emoji-custom.all`

  Now the endpoint `emoji-custom.all` accepts a `name` as parameter, so the filter should work on emojis page withouth the necessity of set `ALLOW_UNSAFE_QUERY_AND_FIELDS_API_PARAMS` env var

- ([#36207](https://github.com/RocketChat/Rocket.Chat/pull/36207)) Introduces the Outbound Message feature to Omnichannel, allowing organizations to initiate proactive communication with contacts through their preferred messaging channel directly from Rocket.Chat

- <details><summary>Updated dependencies [feba290fc403de27efb6bb9a571bec43413e976a, b0a4602a4461200b9872b2b073ec56fa55ecb466, c6ef437d9071dbd8c08152984dc39542b1ae7306, 399ab0233c9cd5d7f25ce955b452feecdc378744]:</summary>
  - @rocket.chat/ui-contexts@23.0.0
  - @rocket.chat/ui-client@23.0.0
  - @rocket.chat/core-typings@7.11.0

  </details>

## 23.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/ui-client@23.0.0-rc.7
  - @rocket.chat/ui-contexts@23.0.0-rc.7

  </details>

## 23.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/ui-client@23.0.0-rc.6
  - @rocket.chat/ui-contexts@23.0.0-rc.6

  </details>

## 23.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/ui-client@23.0.0-rc.5
  - @rocket.chat/ui-contexts@23.0.0-rc.5

  </details>

## 23.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/ui-client@23.0.0-rc.4
  - @rocket.chat/ui-contexts@23.0.0-rc.4

  </details>

## 23.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/ui-client@23.0.0-rc.3
  - @rocket.chat/ui-contexts@23.0.0-rc.3

  </details>

## 23.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/ui-client@23.0.0-rc.2
  - @rocket.chat/ui-contexts@23.0.0-rc.2
  </details>

## 23.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/ui-client@23.0.0-rc.1
  - @rocket.chat/ui-contexts@23.0.0-rc.1

  </details>

## 23.0.0-rc.0

### Patch Changes

- ([#36723](https://github.com/RocketChat/Rocket.Chat/pull/36723) by [@tiagoevanp](https://github.com/tiagoevanp)) Fixes search by name in custom emojis list, by adding a correct parameter to the endpoint `emoji-custom.all`

  Now the endpoint `emoji-custom.all` accepts a `name` as parameter, so the filter should work on emojis page withouth the necessity of set `ALLOW_UNSAFE_QUERY_AND_FIELDS_API_PARAMS` env var

- ([#36207](https://github.com/RocketChat/Rocket.Chat/pull/36207)) Introduces the Outbound Message feature to Omnichannel, allowing organizations to initiate proactive communication with contacts through their preferred messaging channel directly from Rocket.Chat

- <details><summary>Updated dependencies [feba290fc403de27efb6bb9a571bec43413e976a, b0a4602a4461200b9872b2b073ec56fa55ecb466, c6ef437d9071dbd8c08152984dc39542b1ae7306, 399ab0233c9cd5d7f25ce955b452feecdc378744]:</summary>
  - @rocket.chat/ui-contexts@23.0.0-rc.0
  - @rocket.chat/ui-client@23.0.0-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0

  </details>

## 22.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.2
  - @rocket.chat/ui-client@22.0.2
  - @rocket.chat/ui-contexts@22.0.2

  </details>

## 22.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@7.10.1
  - @rocket.chat/ui-client@22.0.1
  - @rocket.chat/ui-contexts@22.0.1
  </details>

## 22.0.0

### Patch Changes

- <details><summary>Updated dependencies [759b178946951f10dfcf0c9daf0f45aceb422998, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, a1c99dfe7bdee81e85164155e61b94b55dcbb752, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/ui-client@22.0.0
  - @rocket.chat/core-typings@7.10.0
  - @rocket.chat/ui-contexts@22.0.0

  </details>

## 22.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.6
  - @rocket.chat/ui-client@22.0.0-rc.6
  - @rocket.chat/ui-contexts@22.0.0-rc.6

  </details>

## 22.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.5
  - @rocket.chat/ui-client@22.0.0-rc.5
  - @rocket.chat/ui-contexts@22.0.0-rc.5
  </details>

## 22.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.4
  - @rocket.chat/ui-client@22.0.0-rc.4
  - @rocket.chat/ui-contexts@22.0.0-rc.4
  </details>

## 22.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.3
  - @rocket.chat/ui-client@22.0.0-rc.3
  - @rocket.chat/ui-contexts@22.0.0-rc.3
  </details>

## 22.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.2
  - @rocket.chat/ui-client@22.0.0-rc.2
  - @rocket.chat/ui-contexts@22.0.0-rc.2

  </details>

## 22.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.1
  - @rocket.chat/ui-client@22.0.0-rc.1
  - @rocket.chat/ui-contexts@22.0.0-rc.1

  </details>

## 22.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [759b178946951f10dfcf0c9daf0f45aceb422998, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, a1c99dfe7bdee81e85164155e61b94b55dcbb752, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/ui-client@22.0.0-rc.0
  - @rocket.chat/core-typings@7.10.0-rc.0
  - @rocket.chat/ui-contexts@22.0.0-rc.0

  </details>

## 21.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.3
  - @rocket.chat/ui-client@21.0.3
  - @rocket.chat/ui-contexts@21.0.3
  </details>

## 21.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.2
  - @rocket.chat/ui-client@21.0.2
  - @rocket.chat/ui-contexts@21.0.2
  </details>

## 21.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/core-typings@7.9.1
    - @rocket.chat/ui-client@21.0.1
    - @rocket.chat/ui-contexts@21.0.1
  </details>

## 21.0.0

### Patch Changes

- ([#36317](https://github.com/RocketChat/Rocket.Chat/pull/36317)) Fixes an issue that causes legitimate URLs to return '#' in links

- <details><summary>Updated dependencies [2cec8acd5beddf5ad0c67c29fe632487cb82b026, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/core-typings@7.9.0
  - @rocket.chat/ui-contexts@21.0.0
  - @rocket.chat/ui-client@21.0.0

  </details>

## 21.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.2
  - @rocket.chat/ui-client@21.0.0-rc.2
  - @rocket.chat/ui-contexts@21.0.0-rc.2
  </details>

## 21.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.1
  - @rocket.chat/ui-client@21.0.0-rc.1
  - @rocket.chat/ui-contexts@21.0.0-rc.1

  </details>

## 21.0.0-rc.0

### Patch Changes

- ([#36317](https://github.com/RocketChat/Rocket.Chat/pull/36317)) Fixes an issue that causes legitimate URLs to return '#' in links

- <details><summary>Updated dependencies [2cec8acd5beddf5ad0c67c29fe632487cb82b026, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.0
  - @rocket.chat/ui-contexts@21.0.0-rc.0
  - @rocket.chat/ui-client@21.0.0-rc.0

  </details>

## 20.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.3
  - @rocket.chat/ui-contexts@20.0.3
  - @rocket.chat/ui-client@20.0.3

  </details>

## 20.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.2
  - @rocket.chat/ui-contexts@20.0.2
  - @rocket.chat/ui-client@20.0.2

  </details>

## 20.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.1
  - @rocket.chat/ui-contexts@20.0.1
  - @rocket.chat/ui-client@20.0.1

  </details>

## 20.0.0

### Patch Changes

- <details><summary>Updated dependencies [3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/core-typings@7.8.0
  - @rocket.chat/ui-contexts@20.0.0
  - @rocket.chat/ui-client@20.0.0

  </details>

## 20.0.0-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.9
  - @rocket.chat/ui-contexts@20.0.0-rc.9
  - @rocket.chat/ui-client@20.0.0-rc.9

  </details>

## 20.0.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.8
  - @rocket.chat/ui-contexts@20.0.0-rc.8
  - @rocket.chat/ui-client@20.0.0-rc.8

  </details>

## 20.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.7
  - @rocket.chat/ui-contexts@20.0.0-rc.7
  - @rocket.chat/ui-client@20.0.0-rc.7

  </details>

## 20.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.6
  - @rocket.chat/ui-contexts@20.0.0-rc.6
  - @rocket.chat/ui-client@20.0.0-rc.6

  </details>

## 20.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.5
  - @rocket.chat/ui-contexts@20.0.0-rc.5
  - @rocket.chat/ui-client@20.0.0-rc.5

  </details>

## 20.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.4
  - @rocket.chat/ui-contexts@20.0.0-rc.4
  - @rocket.chat/ui-client@20.0.0-rc.4

  </details>

## 20.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.3
  - @rocket.chat/ui-client@20.0.0-rc.3
  - @rocket.chat/core-typings@7.8.0-rc.3

  </details>

## 20.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.2
  - @rocket.chat/ui-contexts@20.0.0-rc.2
  - @rocket.chat/ui-client@20.0.0-rc.2

  </details>

## 20.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.1
  - @rocket.chat/ui-contexts@20.0.0-rc.1
  - @rocket.chat/ui-client@20.0.0-rc.1
  </details>

## 20.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.0
  - @rocket.chat/ui-contexts@20.0.0-rc.0
  - @rocket.chat/ui-client@20.0.0-rc.0

  </details>

## 19.0.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.4
  - @rocket.chat/ui-contexts@19.0.4
  - @rocket.chat/ui-client@19.0.4
  </details>

## 19.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.3
  - @rocket.chat/ui-contexts@19.0.3
  - @rocket.chat/ui-client@19.0.3

  </details>

## 19.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.2
  - @rocket.chat/ui-client@19.0.2
  - @rocket.chat/core-typings@7.7.2

  </details>

## 19.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.1
  - @rocket.chat/ui-client@19.0.1
  - @rocket.chat/core-typings@7.7.1

  </details>

## 19.0.0

### Patch Changes

- ([#36016](https://github.com/RocketChat/Rocket.Chat/pull/36016)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- <details><summary>Updated dependencies [aadc7956bdeb281007ef06f158088640a44171df]:</summary>
  - @rocket.chat/ui-client@19.0.0
  - @rocket.chat/ui-contexts@19.0.0
  - @rocket.chat/core-typings@7.7.0

  </details>

## 19.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.6
  - @rocket.chat/ui-contexts@19.0.0-rc.6
  - @rocket.chat/ui-client@19.0.0-rc.6

  </details>

## 19.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.5
  - @rocket.chat/ui-contexts@19.0.0-rc.5
  - @rocket.chat/ui-client@19.0.0-rc.5

  </details>

## 19.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1-rc.4
  - @rocket.chat/ui-contexts@19.0.0-rc.4
  - @rocket.chat/ui-client@19.0.0-rc.4

  </details>

## 19.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.3
  - @rocket.chat/ui-contexts@19.0.0-rc.3
  - @rocket.chat/ui-client@19.0.0-rc.3
  </details>

## 19.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.2
  - @rocket.chat/ui-contexts@19.0.0-rc.2
  - @rocket.chat/ui-client@19.0.0-rc.2
  </details>

## 19.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.1
  - @rocket.chat/ui-contexts@19.0.0-rc.1
  - @rocket.chat/ui-client@19.0.0-rc.1

  </details>

## 19.0.0-rc.0

### Patch Changes

- ([#36016](https://github.com/RocketChat/Rocket.Chat/pull/36016)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- <details><summary>Updated dependencies [aadc7956bdeb281007ef06f158088640a44171df]:</summary>
  - @rocket.chat/ui-client@19.0.0-rc.0
  - @rocket.chat/ui-contexts@19.0.0-rc.0
  - @rocket.chat/core-typings@7.7.0-rc.0

  </details>

## 18.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.2
  - @rocket.chat/ui-contexts@18.0.2
  - @rocket.chat/ui-client@18.0.2
  </details>

## 18.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@7.6.1
- @rocket.chat/ui-contexts@18.0.1
- @rocket.chat/ui-client@18.0.1

</details>

## 18.0.0

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, f545617c2ac3d67af533e64c2670d8d564a56d15, 6bf386dcc2a560963cf719fbc2d96569ce23a2de, 1eeb139158fcd621a2b8d3a7de5bb512e659261d, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 5e3ab1a07163cd22ad4c41502ef232845d26bdc2, 47ae69912cd90743e7bf836fdee4be481a01bbba, 72725d391e79b44e7380ee2fe640e2e4426c77ca, 4b28126ac94cf1d3312b30ad9863ca02673f49d4, 4690c55d8e379d0bd5dfa444f3e0a4175e88d8de]:</summary>
  - @rocket.chat/core-typings@7.6.0
  - @rocket.chat/ui-client@18.0.0
  - @rocket.chat/ui-contexts@18.0.0

  </details>

## 18.0.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.8
  - @rocket.chat/ui-contexts@18.0.0-rc.8
  - @rocket.chat/ui-client@18.0.0-rc.8

  </details>

## 18.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.7
  - @rocket.chat/ui-contexts@18.0.0-rc.7
  - @rocket.chat/ui-client@18.0.0-rc.7

  </details>

## 18.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.6
  - @rocket.chat/ui-contexts@18.0.0-rc.6
  - @rocket.chat/ui-client@18.0.0-rc.6

  </details>

## 18.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.5
  - @rocket.chat/ui-contexts@18.0.0-rc.5
  - @rocket.chat/ui-client@18.0.0-rc.5

  </details>

## 18.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.4
  - @rocket.chat/ui-contexts@18.0.0-rc.4
  - @rocket.chat/ui-client@18.0.0-rc.4

  </details>

## 18.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.3
  - @rocket.chat/ui-contexts@18.0.0-rc.3
  - @rocket.chat/ui-client@18.0.0-rc.3

  </details>

## 18.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.2
  - @rocket.chat/ui-contexts@18.0.0-rc.2
  - @rocket.chat/ui-client@18.0.0-rc.2

  </details>

## 18.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.1
  - @rocket.chat/ui-contexts@18.0.0-rc.1
  - @rocket.chat/ui-client@18.0.0-rc.1

  </details>

## 18.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, f545617c2ac3d67af533e64c2670d8d564a56d15, 6bf386dcc2a560963cf719fbc2d96569ce23a2de, 1eeb139158fcd621a2b8d3a7de5bb512e659261d, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 5e3ab1a07163cd22ad4c41502ef232845d26bdc2, 47ae69912cd90743e7bf836fdee4be481a01bbba, 72725d391e79b44e7380ee2fe640e2e4426c77ca, 4b28126ac94cf1d3312b30ad9863ca02673f49d4, 4690c55d8e379d0bd5dfa444f3e0a4175e88d8de]:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.0
  - @rocket.chat/ui-client@18.0.0-rc.0
  - @rocket.chat/ui-contexts@18.0.0-rc.0

  </details>

## 17.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.1
  - @rocket.chat/ui-contexts@17.0.1
  - @rocket.chat/ui-client@17.0.1

  </details>

## 17.0.0

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 335f19f5d08b7348263b574e4133ecf93145a79c]:</summary>
  - @rocket.chat/ui-client@17.0.0
  - @rocket.chat/ui-contexts@17.0.0
  - @rocket.chat/core-typings@7.5.0
  - @rocket.chat/message-parser@0.31.32

  </details>

## 17.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.5
  - @rocket.chat/ui-contexts@17.0.0-rc.5
  - @rocket.chat/ui-client@17.0.0-rc.5

  </details>

## 17.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.4
  - @rocket.chat/ui-contexts@17.0.0-rc.4
  - @rocket.chat/ui-client@17.0.0-rc.4

  </details>

## 17.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.3
  - @rocket.chat/ui-contexts@17.0.0-rc.3
  - @rocket.chat/ui-client@17.0.0-rc.3

  </details>

## 17.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.0-rc.2
  - @rocket.chat/ui-client@17.0.0-rc.2
  - @rocket.chat/core-typings@7.5.0-rc.2

  </details>

## 17.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.1
  - @rocket.chat/ui-contexts@17.0.0-rc.1
  - @rocket.chat/ui-client@17.0.0-rc.1

  </details>

## 17.0.0-rc.0

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 335f19f5d08b7348263b574e4133ecf93145a79c]:</summary>
  - @rocket.chat/ui-client@17.0.0-rc.0
  - @rocket.chat/ui-contexts@17.0.0-rc.0
  - @rocket.chat/core-typings@7.5.0-rc.0
  - @rocket.chat/message-parser@0.31.32-rc.0

  </details>

## 16.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.1
  - @rocket.chat/ui-contexts@16.0.1
  - @rocket.chat/ui-client@16.0.1

  </details>

## 16.0.0

### Patch Changes

- <details><summary>Updated dependencies [89964144e042c8d9282b51efd89e1e684077fdd7, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/core-typings@7.4.0
  - @rocket.chat/ui-client@16.0.0
  - @rocket.chat/ui-contexts@16.0.0

  </details>

## 16.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.5
  - @rocket.chat/ui-contexts@16.0.0-rc.5
  - @rocket.chat/ui-client@16.0.0-rc.5

  </details>

## 16.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.4
  - @rocket.chat/ui-contexts@16.0.0-rc.4
  - @rocket.chat/ui-client@16.0.0-rc.4

  </details>

## 16.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.3
  - @rocket.chat/ui-contexts@16.0.0-rc.3
  - @rocket.chat/ui-client@16.0.0-rc.3
  </details>

## 16.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.2
  - @rocket.chat/ui-contexts@16.0.0-rc.2
  - @rocket.chat/ui-client@16.0.0-rc.2

  </details>

## 16.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.1
  - @rocket.chat/ui-contexts@16.0.0-rc.1
  - @rocket.chat/ui-client@16.0.0-rc.1

  </details>

## 16.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [89964144e042c8d9282b51efd89e1e684077fdd7, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.0
  - @rocket.chat/ui-client@16.0.0-rc.0
  - @rocket.chat/ui-contexts@16.0.0-rc.0

  </details>

## 15.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.3
  - @rocket.chat/ui-contexts@15.0.3
  - @rocket.chat/ui-client@15.0.3

  </details>

## 15.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.2
  - @rocket.chat/ui-contexts@15.0.2
  - @rocket.chat/ui-client@15.0.2

  </details>

## 15.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.1
  - @rocket.chat/ui-contexts@15.0.1
  - @rocket.chat/ui-client@15.0.1

  </details>

## 15.0.0

### Patch Changes

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca, 8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944]:</summary>
  - @rocket.chat/ui-contexts@15.0.0
  - @rocket.chat/ui-client@15.0.0
  - @rocket.chat/core-typings@7.3.0

  </details>

## 15.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.5
  - @rocket.chat/ui-contexts@15.0.0-rc.5
  - @rocket.chat/ui-client@15.0.0-rc.5

  </details>

## 15.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.4
  - @rocket.chat/ui-contexts@15.0.0-rc.4
  - @rocket.chat/ui-client@15.0.0-rc.4

  </details>

## 15.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.3
  - @rocket.chat/ui-contexts@15.0.0-rc.3
  - @rocket.chat/ui-client@15.0.0-rc.3

  </details>

## 15.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.2
  - @rocket.chat/ui-contexts@15.0.0-rc.2
  - @rocket.chat/ui-client@15.0.0-rc.2

  </details>

## 15.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.1
  - @rocket.chat/ui-contexts@15.0.0-rc.1
  - @rocket.chat/ui-client@15.0.0-rc.1

  </details>

## 15.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca, 8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944]:</summary>
  - @rocket.chat/ui-contexts@15.0.0-rc.0
  - @rocket.chat/ui-client@15.0.0-rc.0
  - @rocket.chat/core-typings@7.3.0-rc.0

  </details>

## 14.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.1
  - @rocket.chat/ui-contexts@14.0.1
  - @rocket.chat/ui-client@14.0.1

  </details>

## 14.0.0

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, c43220dcd8c1df86a6143d6553964ad2173903b3, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, be2ede48ba7774a43189a729b385f441d088b68e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/core-typings@7.2.0
  - @rocket.chat/ui-contexts@14.0.0
  - @rocket.chat/ui-client@14.0.0

  </details>

## 14.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.3
  - @rocket.chat/ui-contexts@14.0.0-rc.3
  - @rocket.chat/ui-client@14.0.0-rc.3

  </details>

## 14.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies [c43220dcd8c1df86a6143d6553964ad2173903b3]:</summary>
  - @rocket.chat/ui-contexts@14.0.0-rc.2
  - @rocket.chat/ui-client@14.0.0-rc.2
  - @rocket.chat/core-typings@7.2.0-rc.2

  </details>

## 14.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.1
  - @rocket.chat/ui-contexts@14.0.0-rc.1
  - @rocket.chat/ui-client@14.0.0-rc.1

  </details>

## 14.0.0-rc.0

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, be2ede48ba7774a43189a729b385f441d088b68e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.0
  - @rocket.chat/ui-contexts@14.0.0-rc.0
  - @rocket.chat/ui-client@14.0.0-rc.0

  </details>

## 13.0.0

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0
  - @rocket.chat/ui-contexts@13.0.0
  - @rocket.chat/ui-client@13.0.0

  </details>

## 13.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.3
  - @rocket.chat/ui-contexts@13.0.0-rc.3
  - @rocket.chat/ui-client@13.0.0-rc.3

  </details>

## 13.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.2
  - @rocket.chat/ui-contexts@13.0.0-rc.2
  - @rocket.chat/ui-client@13.0.0-rc.2

  </details>

## 13.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.1
  - @rocket.chat/ui-contexts@13.0.0-rc.1
  - @rocket.chat/ui-client@13.0.0-rc.1

  </details>

## 13.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.0
  - @rocket.chat/ui-contexts@13.0.0-rc.0
  - @rocket.chat/ui-client@13.0.0-rc.0

  </details>

## 12.0.0

### Minor Changes

- ([#33592](https://github.com/RocketChat/Rocket.Chat/pull/33592)) Adds ability to collapse/expand sidebar groups

### Patch Changes

- <details><summary>Updated dependencies [bcacbb1cee, 9274cf4586, b338807d76, 3ea02d3cc1, e3629e065b, 03d148524b, 760ae5c01a, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/core-typings@7.0.0
  - @rocket.chat/ui-client@12.0.0
  - @rocket.chat/ui-contexts@12.0.0

  </details>

## 12.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.6
  - @rocket.chat/ui-contexts@12.0.0-rc.6
  - @rocket.chat/ui-client@12.0.0-rc.6

  </details>

## 12.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.5
  - @rocket.chat/ui-client@12.0.0-rc.5
  - @rocket.chat/core-typings@7.0.0-rc.5

  </details>

## 12.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.4
  - @rocket.chat/ui-contexts@12.0.0-rc.4
  - @rocket.chat/ui-client@12.0.0-rc.4

  </details>

## 12.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.3
  - @rocket.chat/ui-contexts@12.0.0-rc.3
  - @rocket.chat/ui-client@12.0.0-rc.3

  </details>

## 12.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.2
  - @rocket.chat/ui-contexts@12.0.0-rc.2
  - @rocket.chat/ui-client@12.0.0-rc.2

  </details>

## 12.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.1
  - @rocket.chat/ui-contexts@12.0.0-rc.1
  - @rocket.chat/ui-client@12.0.0-rc.1

  </details>

## 12.0.0-rc.0

### Minor Changes

- ([#33592](https://github.com/RocketChat/Rocket.Chat/pull/33592)) Adds ability to collapse/expand sidebar groups

### Patch Changes

- <details><summary>Updated dependencies [7726d68374, bcacbb1cee, 9274cf4586, b338807d76, 3ea02d3cc1, e3629e065b, 03d148524b, 760ae5c01a, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.0
  - @rocket.chat/ui-client@12.0.0-rc.0
  - @rocket.chat/ui-contexts@12.0.0-rc.0

  </details>

## 11.0.0

### Minor Changes

- ([#32821](https://github.com/RocketChat/Rocket.Chat/pull/32821)) Replaced new `SidebarV2` components under feature preview

### Patch Changes

- <details><summary>Updated dependencies [bb94c9c67a, 274f4f5881, cd0d50016e, 2f9eea03d2, 79c16d315a, 927710d778, 12d6307998]:</summary>
  - @rocket.chat/ui-client@11.0.0
  - @rocket.chat/core-typings@6.13.0
  - @rocket.chat/message-parser@0.31.31
  - @rocket.chat/ui-contexts@11.0.0

  </details>

## 11.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.6
  - @rocket.chat/ui-contexts@11.0.0-rc.6

  </details>

## 11.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.5
  - @rocket.chat/ui-contexts@11.0.0-rc.5
  - @rocket.chat/ui-client@11.0.0-rc.5

  </details>

## 11.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.4
  - @rocket.chat/ui-contexts@11.0.0-rc.4
  - @rocket.chat/ui-client@11.0.0-rc.4

  </details>

## 11.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.3
  - @rocket.chat/ui-contexts@11.0.0-rc.3
  - @rocket.chat/ui-client@11.0.0-rc.3

  </details>

## 11.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.2
  - @rocket.chat/ui-contexts@11.0.0-rc.2
  - @rocket.chat/ui-client@11.0.0-rc.2

  </details>

## 11.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies [2f9eea03d2]:</summary>
  - @rocket.chat/ui-client@11.0.0-rc.1
  - @rocket.chat/ui-contexts@11.0.0-rc.1
  - @rocket.chat/core-typings@6.13.0-rc.1

  </details>

## 11.0.0-rc.0

### Minor Changes

- ([#32821](https://github.com/RocketChat/Rocket.Chat/pull/32821)) Replaced new `SidebarV2` components under feature preview

### Patch Changes

- <details><summary>Updated dependencies [bb94c9c67a, 274f4f5881, cd0d50016e, 79c16d315a, 927710d778, 12d6307998]:</summary>
  - @rocket.chat/ui-client@11.0.0-rc.0
  - @rocket.chat/core-typings@6.13.0-rc.0
  - @rocket.chat/message-parser@0.31.30-rc.0
  - @rocket.chat/ui-contexts@11.0.0-rc.0

  </details>

## 10.0.1

### Patch Changes

- <details><summary>Updated dependencies [3cbb9f6252]:</summary>
  - @rocket.chat/message-parser@0.31.30
  - @rocket.chat/core-typings@6.12.1
  - @rocket.chat/ui-contexts@10.0.1
  - @rocket.chat/ui-client@10.0.1

  </details>

## 10.0.0

### Patch Changes

- ([#32968](https://github.com/RocketChat/Rocket.Chat/pull/32968)) Bumped @rocket.chat/fuselage that fixes the Menu onPointerUp event behavior

- <details><summary>Updated dependencies [8ea6517c4e, 7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/ui-client@10.0.0
  - @rocket.chat/core-typings@6.12.0
  - @rocket.chat/ui-contexts@10.0.0

  </details>

## 10.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.6
  - @rocket.chat/ui-contexts@10.0.0-rc.6
  - @rocket.chat/ui-client@10.0.0-rc.6

  </details>

## 10.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.5
  - @rocket.chat/ui-contexts@10.0.0-rc.5
  - @rocket.chat/ui-client@10.0.0-rc.5

  </details>

## 10.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.4
  - @rocket.chat/ui-contexts@10.0.0-rc.4
  - @rocket.chat/ui-client@10.0.0-rc.4

  </details>

## 10.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.3
  - @rocket.chat/ui-contexts@10.0.0-rc.3
  - @rocket.chat/ui-client@10.0.0-rc.3

  </details>

## 10.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.2
  - @rocket.chat/ui-contexts@10.0.0-rc.2
  - @rocket.chat/ui-client@10.0.0-rc.2

  </details>

## 10.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.1
  - @rocket.chat/ui-contexts@10.0.0-rc.1
  - @rocket.chat/ui-client@10.0.0-rc.1

  </details>

## 10.0.0-rc.0

### Patch Changes

- ([#32968](https://github.com/RocketChat/Rocket.Chat/pull/32968)) Bumped @rocket.chat/fuselage that fixes the Menu onPointerUp event behavior

- <details><summary>Updated dependencies [8ea6517c4e, 7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/ui-client@10.0.0-rc.0
  - @rocket.chat/core-typings@6.12.0-rc.0
  - @rocket.chat/ui-contexts@10.0.0-rc.0

  </details>

## 9.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.2
  - @rocket.chat/ui-contexts@9.0.2
  - @rocket.chat/ui-client@9.0.2
  </details>

## 9.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.1
  - @rocket.chat/ui-contexts@9.0.1
  - @rocket.chat/ui-client@9.0.1

  </details>

## 9.0.0

### Patch Changes

- <details><summary>Updated dependencies [1b7b1161cf, 2d89a0c448, 24f7df4894, 3ffe4a2944, 4e8aa575a6, b8e5887fb9]:</summary>
  - @rocket.chat/ui-client@9.0.0
  - @rocket.chat/core-typings@6.11.0
  - @rocket.chat/ui-contexts@9.0.0

  </details>

## 9.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.6
  - @rocket.chat/ui-contexts@9.0.0-rc.6
  - @rocket.chat/ui-client@9.0.0-rc.6

  </details>

## 9.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.5
  - @rocket.chat/ui-contexts@9.0.0-rc.5
  - @rocket.chat/ui-client@9.0.0-rc.5

  </details>

## 9.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.4
  - @rocket.chat/ui-contexts@9.0.0-rc.4
  - @rocket.chat/ui-client@9.0.0-rc.4

  </details>

## 9.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.3
  - @rocket.chat/ui-contexts@9.0.0-rc.3
  - @rocket.chat/ui-client@9.0.0-rc.3

  </details>

## 9.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.2
  - @rocket.chat/ui-contexts@9.0.0-rc.2
  - @rocket.chat/ui-client@9.0.0-rc.2

  </details>

## 9.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.1
  - @rocket.chat/ui-contexts@9.0.0-rc.1
  - @rocket.chat/ui-client@9.0.0-rc.1

  </details>

## 9.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [1b7b1161cf, 2d89a0c448, 24f7df4894, 3ffe4a2944, 4e8aa575a6, b8e5887fb9]:</summary>
  - @rocket.chat/ui-client@9.0.0-rc.0
  - @rocket.chat/core-typings@6.11.0-rc.0
  - @rocket.chat/ui-contexts@9.0.0-rc.0

  </details>

## 8.0.2

### Patch Changes

- <details><summary>Updated dependencies [ca6a9d8de8, ca6a9d8de8, ca6a9d8de8, ca6a9d8de8]:</summary>
  - @rocket.chat/core-typings@6.10.2
  - @rocket.chat/ui-contexts@8.0.2
  - @rocket.chat/ui-client@8.0.2

  </details>

## 8.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.1
  - @rocket.chat/ui-contexts@8.0.1
  - @rocket.chat/ui-client@8.0.1

  </details>

## 8.0.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- ([#32609](https://github.com/RocketChat/Rocket.Chat/pull/32609)) Fixes long katex lines overflowing the message component

- <details><summary>Updated dependencies [1240c874a5, 5f95c4ec6b, f75a2cb4bb, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0
  - @rocket.chat/ui-contexts@8.0.0
  - @rocket.chat/ui-client@8.0.0

  </details>

## 8.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.7
  - @rocket.chat/ui-contexts@8.0.0-rc.7
  - @rocket.chat/ui-client@8.0.0-rc.7

  </details>

## 8.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.6
  - @rocket.chat/ui-contexts@8.0.0-rc.6
  - @rocket.chat/ui-client@8.0.0-rc.6

  </details>

## 8.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.5
  - @rocket.chat/ui-contexts@8.0.0-rc.5
  - @rocket.chat/ui-client@8.0.0-rc.5

  </details>

## 8.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.4
  - @rocket.chat/ui-contexts@8.0.0-rc.4
  - @rocket.chat/ui-client@8.0.0-rc.4

  </details>

## 8.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.3
  - @rocket.chat/ui-contexts@8.0.0-rc.3
  - @rocket.chat/ui-client@8.0.0-rc.3

  </details>

## 8.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.2
  - @rocket.chat/ui-contexts@8.0.0-rc.2
  - @rocket.chat/ui-client@8.0.0-rc.2

  </details>

## 8.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.1
  - @rocket.chat/ui-contexts@8.0.0-rc.1
  - @rocket.chat/ui-client@8.0.0-rc.1

  </details>

## 8.0.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- ([#32609](https://github.com/RocketChat/Rocket.Chat/pull/32609)) Fixes long katex lines overflowing the message component

- <details><summary>Updated dependencies [1240c874a5, 5f95c4ec6b, f75a2cb4bb, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.0
  - @rocket.chat/ui-contexts@8.0.0-rc.0
  - @rocket.chat/ui-client@8.0.0-rc.0

## 7.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.3
  - @rocket.chat/ui-contexts@7.0.3
  - @rocket.chat/ui-client@7.0.3

  </details>

## 7.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.2
  - @rocket.chat/ui-contexts@7.0.2
  - @rocket.chat/ui-client@7.0.2

  </details>

## 7.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.1
  - @rocket.chat/ui-contexts@7.0.1
  - @rocket.chat/ui-client@7.0.1

  </details>

## 7.0.0

### Patch Changes

- <details><summary>Updated dependencies [ff4e396416, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0
  - @rocket.chat/ui-contexts@7.0.0
  - @rocket.chat/ui-client@7.0.0

  </details>

## 7.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.2
  - @rocket.chat/ui-contexts@7.0.0-rc.2
  - @rocket.chat/ui-client@7.0.0-rc.2

  </details>

## 7.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.1
  - @rocket.chat/ui-contexts@7.0.0-rc.1
  - @rocket.chat/ui-client@7.0.0-rc.1

  </details>

## 7.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [ff4e396416, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.0
  - @rocket.chat/ui-contexts@7.0.0-rc.0
  - @rocket.chat/ui-client@7.0.0-rc.0

  </details>

## 6.0.0

### Patch Changes

- <details><summary>Updated dependencies [c47a8e3514, b94ca7c30b, 4aba7c8a26, c0d54d742a]:</summary>
  - @rocket.chat/core-typings@6.8.0
  - @rocket.chat/ui-contexts@6.0.0
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/ui-client@6.0.0

  </details>

## 6.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies [b94ca7c30b]:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.2
  - @rocket.chat/ui-contexts@6.0.0-rc.2
  - @rocket.chat/ui-client@6.0.0-rc.2

  </details>

## 6.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.1
  - @rocket.chat/ui-contexts@6.0.0-rc.1
  - @rocket.chat/ui-client@6.0.0-rc.1

  </details>

## 6.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c47a8e3514, 4aba7c8a26, c0d54d742a]:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.0
  - @rocket.chat/ui-contexts@6.0.0-rc.0
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/ui-client@6.0.0-rc.0

## 5.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.2
  - @rocket.chat/ui-contexts@5.0.2
  - @rocket.chat/ui-client@5.0.2

  </details>

## 5.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.1
  - @rocket.chat/ui-contexts@5.0.1
  - @rocket.chat/ui-client@5.0.1

  </details>

## 5.0.0

### Patch Changes

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, b9e897a8f5, 5ad65ff3da]:</summary>
  - @rocket.chat/core-typings@6.7.0
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/ui-contexts@5.0.0
  - @rocket.chat/ui-client@5.0.0

  </details>

## 5.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.4
  - @rocket.chat/ui-contexts@5.0.0-rc.4
  - @rocket.chat/ui-client@5.0.0-rc.4

  </details>

## 5.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.3
  - @rocket.chat/ui-contexts@5.0.0-rc.3
  - @rocket.chat/ui-client@5.0.0-rc.3

  </details>

## 5.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.2
  - @rocket.chat/ui-contexts@5.0.0-rc.2
  - @rocket.chat/ui-client@5.0.0-rc.2

  </details>

## 5.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.1
  - @rocket.chat/ui-contexts@5.0.0-rc.1
  - @rocket.chat/ui-client@5.0.0-rc.1

  </details>

## 5.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, b9e897a8f5, 5ad65ff3da]:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.0
  - @rocket.chat/message-parser@0.31.29-rc.0
  - @rocket.chat/ui-contexts@5.0.0-rc.0
  - @rocket.chat/ui-client@5.0.0-rc.0

  </details>

## 4.0.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.6
  - @rocket.chat/ui-contexts@4.0.6
  - @rocket.chat/ui-client@4.0.6

  </details>

## 4.0.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.5
  - @rocket.chat/ui-client@4.0.5
  - @rocket.chat/core-typings@6.6.5

  </details>

## 4.0.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.4
  - @rocket.chat/ui-contexts@4.0.4
  - @rocket.chat/ui-client@4.0.4

  </details>

## 4.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.3
  - @rocket.chat/ui-contexts@4.0.3
  - @rocket.chat/ui-client@4.0.3

  </details>

## 4.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.2
  - @rocket.chat/ui-client@4.0.2
  - @rocket.chat/core-typings@6.6.2

  </details>

## 4.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.1
  - @rocket.chat/ui-contexts@4.0.1
  - @rocket.chat/ui-client@4.0.1

  </details>

## 4.0.0

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- ([#31349](https://github.com/RocketChat/Rocket.Chat/pull/31349) by [@Subhojit-Dey1234](https://github.com/Subhojit-Dey1234)) feat: Implemented InlineCode handling in Bold, Italic and Strike

- <details><summary>Updated dependencies [b223cbde14, b2b0035162, 9cb97965ba, dbb08ef948, dd5fd6d2c8, fdd9852079, b4b2cd20a8]:</summary>
  - @rocket.chat/core-typings@6.6.0
  - @rocket.chat/ui-contexts@4.0.0
  - @rocket.chat/ui-client@4.0.0

  </details>

## 4.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.7
  - @rocket.chat/ui-contexts@4.0.0-rc.7
  - @rocket.chat/ui-client@4.0.0-rc.7

  </details>

## 4.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.6
  - @rocket.chat/ui-contexts@4.0.0-rc.6
  - @rocket.chat/ui-client@4.0.0-rc.6

  </details>

## 4.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.5
  - @rocket.chat/ui-contexts@4.0.0-rc.5
  - @rocket.chat/ui-client@4.0.0-rc.5

  </details>

## 4.0.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.4
- @rocket.chat/ui-contexts@4.0.0-rc.4
- @rocket.chat/ui-client@4.0.0-rc.4

## 4.0.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.3
- @rocket.chat/ui-contexts@4.0.0-rc.3
- @rocket.chat/ui-client@4.0.0-rc.3

## 4.0.0-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.2
- @rocket.chat/ui-contexts@4.0.0-rc.2
- @rocket.chat/ui-client@4.0.0-rc.2

## 4.0.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.1
- @rocket.chat/ui-contexts@4.0.0-rc.1
- @rocket.chat/ui-client@4.0.0-rc.1

## 4.0.0-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- dbb08ef948: feat: Implemented InlineCode handling in Bold, Italic and Strike
- Updated dependencies [b223cbde14]
- Updated dependencies [b2b0035162]
- Updated dependencies [9cb97965ba]
- Updated dependencies [dbb08ef948]
- Updated dependencies [dd5fd6d2c8]
- Updated dependencies [fdd9852079]
- Updated dependencies [b4b2cd20a8]
  - @rocket.chat/core-typings@6.6.0-rc.0
  - @rocket.chat/ui-contexts@4.0.0-rc.0
  - @rocket.chat/ui-client@4.0.0-rc.0

## 3.0.3

### Patch Changes

- @rocket.chat/core-typings@6.5.3
- @rocket.chat/ui-contexts@3.0.3
- @rocket.chat/ui-client@3.0.3

## 3.0.2

### Patch Changes

- @rocket.chat/core-typings@6.5.2
- @rocket.chat/ui-contexts@3.0.2
- @rocket.chat/ui-client@3.0.2

## 3.0.1

### Patch Changes

- Updated dependencies [c2b224fd82]
  - @rocket.chat/core-typings@6.5.1
  - @rocket.chat/ui-contexts@3.0.1
  - @rocket.chat/ui-client@3.0.1

## 3.0.0

### Patch Changes

- c2f337664e: fixed an issue with mentions showing usernames instead of names on smaller screens
- Updated dependencies [7da1edf866]
- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/ui-contexts@3.0.0
  - @rocket.chat/core-typings@6.5.0
  - @rocket.chat/ui-client@3.0.0

## 3.0.0-rc.19

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.19
- @rocket.chat/ui-contexts@3.0.0-rc.19
- @rocket.chat/ui-client@3.0.0-rc.19

## 3.0.0-rc.18

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.18
- @rocket.chat/ui-contexts@3.0.0-rc.18
- @rocket.chat/ui-client@3.0.0-rc.18

## 3.0.0-rc.17

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.17
- @rocket.chat/ui-contexts@3.0.0-rc.17
- @rocket.chat/ui-client@3.0.0-rc.17

## 3.0.0-rc.16

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.16
- @rocket.chat/ui-contexts@3.0.0-rc.16
- @rocket.chat/ui-client@3.0.0-rc.16

## 3.0.0-rc.15

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.15
- @rocket.chat/ui-contexts@3.0.0-rc.15
- @rocket.chat/ui-client@3.0.0-rc.15

## 3.0.0-rc.14

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.14
- @rocket.chat/ui-contexts@3.0.0-rc.14
- @rocket.chat/ui-client@3.0.0-rc.14

## 3.0.0-rc.13

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.13
- @rocket.chat/ui-contexts@3.0.0-rc.13
- @rocket.chat/ui-client@3.0.0-rc.13

## 3.0.0-rc.12

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.12
- @rocket.chat/ui-contexts@3.0.0-rc.12
- @rocket.chat/ui-client@3.0.0-rc.12

## 3.0.0-rc.11

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.11
- @rocket.chat/ui-contexts@3.0.0-rc.11
- @rocket.chat/ui-client@3.0.0-rc.11

## 3.0.0-rc.10

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.10
- @rocket.chat/ui-contexts@3.0.0-rc.10
- @rocket.chat/ui-client@3.0.0-rc.10

## 3.0.0-rc.9

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.9
- @rocket.chat/ui-contexts@3.0.0-rc.9
- @rocket.chat/ui-client@3.0.0-rc.9

## 3.0.0-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.8
- @rocket.chat/ui-contexts@3.0.0-rc.8
- @rocket.chat/ui-client@3.0.0-rc.8

## 3.0.0-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.7
- @rocket.chat/ui-contexts@3.0.0-rc.7
- @rocket.chat/ui-client@3.0.0-rc.7

## 3.0.0-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.6
- @rocket.chat/ui-contexts@3.0.0-rc.6
- @rocket.chat/ui-client@3.0.0-rc.6

## 3.0.0-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.5
- @rocket.chat/ui-contexts@3.0.0-rc.5
- @rocket.chat/ui-client@3.0.0-rc.5

## 3.0.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.4
- @rocket.chat/ui-contexts@3.0.0-rc.4
- @rocket.chat/ui-client@3.0.0-rc.4

## 3.0.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.3
- @rocket.chat/ui-contexts@3.0.0-rc.3
- @rocket.chat/ui-client@3.0.0-rc.3

## 3.0.0-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.2
- @rocket.chat/ui-contexts@3.0.0-rc.2
- @rocket.chat/ui-client@3.0.0-rc.2

## 3.0.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.1
- @rocket.chat/ui-contexts@3.0.0-rc.1
- @rocket.chat/ui-client@3.0.0-rc.1

## 3.0.0-rc.0

### Patch Changes

- c2f337664e: fixed an issue with mentions showing usernames instead of names on smaller screens
- Updated dependencies [7da1edf866]
- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/ui-contexts@3.0.0-rc.0
  - @rocket.chat/core-typings@6.5.0-rc.0
  - @rocket.chat/ui-client@3.0.0-rc.0

## 2.0.8

### Patch Changes

- @rocket.chat/core-typings@6.4.8
- @rocket.chat/ui-contexts@2.0.8
- @rocket.chat/ui-client@2.0.8

## 2.0.7

### Patch Changes

- @rocket.chat/core-typings@6.4.7
- @rocket.chat/ui-contexts@2.0.7
- @rocket.chat/ui-client@2.0.7

## 2.0.6

### Patch Changes

- @rocket.chat/core-typings@6.4.6
- @rocket.chat/ui-contexts@2.0.6
- @rocket.chat/ui-client@2.0.6

## 2.0.5

### Patch Changes

- @rocket.chat/core-typings@6.4.5
- @rocket.chat/ui-contexts@2.0.5
- @rocket.chat/ui-client@2.0.5

## 2.0.4

### Patch Changes

- @rocket.chat/core-typings@6.4.4
- @rocket.chat/ui-contexts@2.0.4
- @rocket.chat/ui-client@2.0.4

## 2.0.3

### Patch Changes

- @rocket.chat/core-typings@6.4.3
- @rocket.chat/ui-contexts@2.0.3
- @rocket.chat/ui-client@2.0.3

## 2.0.2

### Patch Changes

- @rocket.chat/core-typings@6.4.2
- @rocket.chat/ui-contexts@2.0.2
- @rocket.chat/ui-client@2.0.2

## 2.0.1

### Patch Changes

- @rocket.chat/core-typings@6.4.1
- @rocket.chat/ui-contexts@2.0.1
- @rocket.chat/ui-client@2.0.1

## 2.0.0

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [074db3b419]
- Updated dependencies [1041d4d361]
- Updated dependencies [61128364d6]
- Updated dependencies [d45365436e]
- Updated dependencies [b8f3d5014f]
- Updated dependencies [ee3815fce4]
  - @rocket.chat/core-typings@6.4.0
  - @rocket.chat/ui-client@2.0.0
  - @rocket.chat/ui-contexts@2.0.0

## 2.0.0-rc.5

### Patch Changes

- Updated dependencies [1041d4d361]
  - @rocket.chat/core-typings@6.4.0-rc.5
  - @rocket.chat/ui-contexts@2.0.0-rc.5
  - @rocket.chat/ui-client@2.0.0-rc.5

## 2.0.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.4
- @rocket.chat/ui-contexts@2.0.0-rc.4
- @rocket.chat/ui-client@2.0.0-rc.4

## 2.0.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.3
- @rocket.chat/ui-contexts@2.0.0-rc.3
- @rocket.chat/ui-client@2.0.0-rc.3

## 2.0.0-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.2
- @rocket.chat/ui-contexts@2.0.0-rc.2
- @rocket.chat/ui-client@2.0.0-rc.2

## 2.0.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.1
- @rocket.chat/ui-contexts@2.0.0-rc.1
- @rocket.chat/ui-client@2.0.0-rc.1

## 2.0.0-rc.0

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [074db3b419]
- Updated dependencies [61128364d6]
- Updated dependencies [d45365436e]
- Updated dependencies [b8f3d5014f]
- Updated dependencies [ee3815fce4]
  - @rocket.chat/core-typings@6.4.0-rc.0
  - @rocket.chat/ui-client@2.0.0-rc.0
  - @rocket.chat/ui-contexts@2.0.0-rc.0

## 1.0.8

### Patch Changes

- @rocket.chat/core-typings@6.3.8
- @rocket.chat/ui-contexts@1.0.8
- @rocket.chat/ui-client@1.0.8

## 1.0.7

### Patch Changes

- @rocket.chat/core-typings@6.3.7
- @rocket.chat/ui-contexts@1.0.7
- @rocket.chat/ui-client@1.0.7

## 1.0.6

### Patch Changes

- @rocket.chat/core-typings@6.3.6
- @rocket.chat/ui-contexts@1.0.6
- @rocket.chat/ui-client@1.0.6

## 1.0.5

### Patch Changes

- @rocket.chat/core-typings@6.3.5
- @rocket.chat/ui-contexts@1.0.5
- @rocket.chat/ui-client@1.0.5

## 1.0.4

### Patch Changes

- @rocket.chat/core-typings@6.3.4
- @rocket.chat/ui-contexts@1.0.4
- @rocket.chat/ui-client@1.0.4

## 1.0.3

### Patch Changes

- @rocket.chat/core-typings@6.3.3
- @rocket.chat/ui-contexts@1.0.3
- @rocket.chat/ui-client@1.0.3

## 1.0.2

### Patch Changes

- @rocket.chat/core-typings@6.3.2
- @rocket.chat/ui-contexts@1.0.2
- @rocket.chat/ui-client@1.0.2

## 1.0.1

### Patch Changes

- @rocket.chat/core-typings@6.3.1
- @rocket.chat/ui-contexts@1.0.1
- @rocket.chat/ui-client@1.0.1

## 1.0.0

### Minor Changes

- 9ea8088f06: fix: respect useEmoji preference for messages
- e01bbcca54: Fixed mentions and emojis inside inside bold, italic or strikethrough texts

### Patch Changes

- cde2539619: chore(meteor): Update mention style
- Updated dependencies [e14ec50816]
- Updated dependencies [9da856cc67]
- Updated dependencies [baaa38f7f4]
- Updated dependencies [f76d514341]
- Updated dependencies [12d97e16c2]
- Updated dependencies [48ac55f4ea]
  - @rocket.chat/core-typings@6.3.0
  - @rocket.chat/ui-client@1.0.0
  - @rocket.chat/ui-contexts@1.0.0

## 1.0.0-rc.10

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.10
- @rocket.chat/ui-client@1.0.0-rc.10
- @rocket.chat/core-typings@6.3.0-rc.10

## 1.0.0-rc.9

### Patch Changes

- Updated dependencies [48ac55f4ea]
  - @rocket.chat/core-typings@6.3.0-rc.9
  - @rocket.chat/ui-contexts@1.0.0-rc.9
  - @rocket.chat/ui-client@1.0.0-rc.9

## 1.0.0-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.8
- @rocket.chat/ui-contexts@1.0.0-rc.8
- @rocket.chat/ui-client@1.0.0-rc.8

## 1.0.0-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.7
- @rocket.chat/ui-contexts@1.0.0-rc.7
- @rocket.chat/ui-client@1.0.0-rc.7

## 1.0.0-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.6
- @rocket.chat/ui-contexts@1.0.0-rc.6
- @rocket.chat/ui-client@1.0.0-rc.6

## 1.0.0-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.5
- @rocket.chat/ui-contexts@1.0.0-rc.5
- @rocket.chat/ui-client@1.0.0-rc.5

## 1.0.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.4
- @rocket.chat/ui-contexts@1.0.0-rc.4
- @rocket.chat/ui-client@1.0.0-rc.4

## 1.0.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.3
- @rocket.chat/ui-contexts@1.0.0-rc.3
- @rocket.chat/ui-client@1.0.0-rc.3

## 1.0.0-rc.2

### Patch Changes

- Updated dependencies [f76d514341]
  - @rocket.chat/ui-client@1.0.0-rc.2
  - @rocket.chat/ui-contexts@1.0.0-rc.2
  - @rocket.chat/core-typings@6.3.0-rc.2

## 1.0.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.1
- @rocket.chat/ui-contexts@1.0.0-rc.1
- @rocket.chat/ui-client@1.0.0-rc.1

## 1.0.0-rc.0

### Minor Changes

- 9ea8088f06: fix: respect useEmoji preference for messages
- e01bbcca54: Fixed mentions and emojis inside inside bold, italic or strikethrough texts

### Patch Changes

- cde2539619: chore(meteor): Update mention style
- Updated dependencies [e14ec50816]
- Updated dependencies [9da856cc67]
- Updated dependencies [baaa38f7f4]
- Updated dependencies [12d97e16c2]
  - @rocket.chat/core-typings@6.3.0-rc.0
  - @rocket.chat/ui-client@1.0.0-rc.0
  - @rocket.chat/ui-contexts@1.0.0-rc.0
