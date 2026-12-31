# @rocket.chat/uikit-playground

## 0.7.20-rc.0

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 326d4bd3842f4c2150fb945ef758e22a5994f4c0, 704b6bbb90ede761db95da99cb2fd56a918dc24d, c6ab45e3e01aab5e80c471874b78b4af388a75db, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 5ce096236dc797e68367d426f381c7ed44a64d5d, 3e4ae5c19f4e1013185d9da408d012f1cb865d0b, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 5a67fbef25e46a7102980f8b2eff446144ca7592, 5a67fbef25e46a7102980f8b2eff446144ca7592, 7bd48dbab6b31728011c069f2ff9016ad7443699, 5a67fbef25e46a7102980f8b2eff446144ca7592, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, 2ae248036502e86bba296913951b20db399952cb, 40a6b86ae6ead46c4d358befa6356cab4837574c, 9cbd30d603f6b08f23bfc1e92254c1833bf330f9, e4a10bb6d5c257728ef5068ccf9ec8733eed3dca, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 340ad0f12afa488d58c055994da85966acaf61ad, acee05d3c725be775d3a99bceb9b0ff8ac6e795e, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, 22423b65f814b0e006325f8ffea920c642c913c6, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6999db88a3ecb7005952f97f0dcefaa3ad68f518, a51d859fa065717ba5e20caee0eba10c0632e8ac, 63b538057163ed1af34956959d1f79f75d0a4874, 156b72d9770e97de49cae8427f4cf710f4f63474, 7bd48dbab6b31728011c069f2ff9016ad7443699, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 6501c358db3a075e7f373cab068b2ff9216b619e, 1af665c94c0394ac8e6b7d7c3c93a4f30ebe25e1, 2ae248036502e86bba296913951b20db399952cb, 6501c358db3a075e7f373cab068b2ff9216b619e, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 137683dedb5bbd72bc75cf1fa73f70ef351ba23c, ebf0e8bc27a4b9130f3428a5d1e9211d4afc7073, 76de24ff24d804e56ec89d66d0da3bb648e1833d, 704b6bbb90ede761db95da99cb2fd56a918dc24d, 6501c358db3a075e7f373cab068b2ff9216b619e, a160b43e7603f283d4dc98e4879ecba4e7a6a7ec, fdc395a869f436ab2a60c4cf6500736445617408, 83d27552e98cb956399df4afd3815aa6175c731f, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 65aaceefe4eb1104e2e72927df187d294b594d2a, a5a71884a76c79984bcfd91f90ca09c7428b844c, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 24f831aa75989d0a3c45ea6391bcf87b6f371f6d, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, a5bedf40a77ef9cd0afd7d0672ff7a46bdd6ed54, 780264b9259638c85988ad820dde4d0901f67521, a7265e759488a42290c2b8face50d40e599b8651, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, faa84602d0e568cf50ac28fa49942d37552099eb, 65872262bb2e868a9bdfe522d01e6774b4cca308, f991bbe4e0ad1b10a444762115ab83c3a404eac6, f8b6c3513b2bb86d6ad75b515b718e91726469f7, ee40f086971ba0cb5e59dc6a824cc6d000657198, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, 7d61a56752bf5cef502d036ad1558343bf1cfc08, 21c641fc23169830ff923a19268b1d896208a46d, b745dcdc173d7d2c966016556570d9b27f3afc06, 326d4bd3842f4c2150fb945ef758e22a5994f4c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/fuselage@3.0.0-rc.0
  - @rocket.chat/fuselage-tokens@0.38.0-rc.0
  - @rocket.chat/ui-contexts@38.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.45.0-rc.0
  - @rocket.chat/fuselage-toastbar@3.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@38.0.0-rc.0
  - @rocket.chat/icons@0.54.0-rc.0
  - @rocket.chat/logo@0.34.0-rc.0
  - @rocket.chat/ui-avatar@34.0.0-rc.0

  </details>

## 0.7.19

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, 46cba6391140d334aecbe764a0fc3341feb27ce9, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, 0f059eec0e4010d783a88b611c9482d5e0cea84c, 51f681b5e628e6eb98ad013afecbe9233316a0ba, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 51f681b5e628e6eb98ad013afecbe9233316a0ba, 42f9f7efa463480e5168ff054a66f9c086bbf809, 51f681b5e628e6eb98ad013afecbe9233316a0ba, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 618aecf18c5a51bafc49c1852eee5d441d9c8238]:</summary>
  - @rocket.chat/fuselage@2.0.0
  - @rocket.chat/icons@0.53.0
  - @rocket.chat/css-in-js@0.34.0
  - @rocket.chat/fuselage-ui-kit@37.0.0
  - @rocket.chat/fuselage-tokens@0.37.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/ui-contexts@37.0.0
  - @rocket.chat/styled@0.35.0
  - @rocket.chat/fuselage-toastbar@2.0.0
  - @rocket.chat/ui-avatar@33.0.0
  - @rocket.chat/fuselage-hooks@0.44.1
  - @rocket.chat/logo@0.33.4

  </details>

## 0.7.19-rc.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, 46cba6391140d334aecbe764a0fc3341feb27ce9, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, 0f059eec0e4010d783a88b611c9482d5e0cea84c, 51f681b5e628e6eb98ad013afecbe9233316a0ba, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 51f681b5e628e6eb98ad013afecbe9233316a0ba, 42f9f7efa463480e5168ff054a66f9c086bbf809, 51f681b5e628e6eb98ad013afecbe9233316a0ba, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 618aecf18c5a51bafc49c1852eee5d441d9c8238]:</summary>
  - @rocket.chat/fuselage@2.0.0-rc.0
  - @rocket.chat/icons@0.53.0-rc.0
  - @rocket.chat/css-in-js@0.34.0-rc.0
  - @rocket.chat/fuselage-ui-kit@37.0.0-rc.0
  - @rocket.chat/fuselage-tokens@0.37.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/ui-contexts@37.0.0-rc.0
  - @rocket.chat/styled@0.35.0-rc.0
  - @rocket.chat/fuselage-toastbar@2.0.0-rc.0
  - @rocket.chat/ui-avatar@33.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.1-rc.0
  - @rocket.chat/logo@0.33.4-rc.0

  </details>

## 0.7.18

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 0b9d5f8d2caad828653bd1abc237e24a9c730752, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, 325ca24f7a377f4af406969f1a2626d15d3ec619, 325ca24f7a377f4af406969f1a2626d15d3ec619, 325ca24f7a377f4af406969f1a2626d15d3ec619, 325ca24f7a377f4af406969f1a2626d15d3ec619, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 2d3331be63dde3449245963c33444dcb15fa8869, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, a838cc5af0652f59d0ab30aa1a488abded0622b1, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, cd88334c72f7f2310706abc4d481a2712019e373, a39b03fe5c248079365162e31994e1dece63e7c2, 05e9b38a001919252360351f0bc3e46cc990a6ac, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 7ae0f74b707a943b543f034369388387fe0dc10c, 23698f9d08d34d3c145f116b5303b542e8342f9e, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 1a997506d74bff2afa933dd2b9403ff9d2e6d5bb, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 982270a515cc061aafccb82a0605a36ce929d56c]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/fuselage-ui-kit@36.0.0
  - @rocket.chat/fuselage@1.0.0
  - @rocket.chat/ui-contexts@36.0.0
  - @rocket.chat/ui-avatar@32.0.0
  - @rocket.chat/fuselage-hooks@0.44.0
  - @rocket.chat/fuselage-toastbar@1.0.0
  - @rocket.chat/fuselage-tokens@0.36.0
  - @rocket.chat/icons@0.52.0
  - @rocket.chat/logo@0.33.3
  - @rocket.chat/styled@0.34.2
  - @rocket.chat/css-in-js@0.33.3

  </details>

## 0.7.18-rc.0

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 0b9d5f8d2caad828653bd1abc237e24a9c730752, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, 325ca24f7a377f4af406969f1a2626d15d3ec619, 325ca24f7a377f4af406969f1a2626d15d3ec619, 325ca24f7a377f4af406969f1a2626d15d3ec619, 325ca24f7a377f4af406969f1a2626d15d3ec619, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, 909b2e6aa0a360075c5a91eb52b955824909423a, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 2d3331be63dde3449245963c33444dcb15fa8869, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, a838cc5af0652f59d0ab30aa1a488abded0622b1, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, cd88334c72f7f2310706abc4d481a2712019e373, a39b03fe5c248079365162e31994e1dece63e7c2, 05e9b38a001919252360351f0bc3e46cc990a6ac, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 7ae0f74b707a943b543f034369388387fe0dc10c, 23698f9d08d34d3c145f116b5303b542e8342f9e, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 1a997506d74bff2afa933dd2b9403ff9d2e6d5bb, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 982270a515cc061aafccb82a0605a36ce929d56c]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@36.0.0-rc.0
  - @rocket.chat/fuselage@1.0.0-rc.0
  - @rocket.chat/ui-contexts@36.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.0-rc.0
  - @rocket.chat/fuselage-toastbar@1.0.0-rc.0
  - @rocket.chat/fuselage-tokens@0.36.0-rc.0
  - @rocket.chat/icons@0.52.0-rc.0
  - @rocket.chat/logo@0.33.3-rc.0
  - @rocket.chat/styled@0.34.2-rc.0
  - @rocket.chat/ui-avatar@32.0.0-rc.0
  - @rocket.chat/css-in-js@0.33.3-rc.0

  </details>

## 0.7.17

### Patch Changes

- <details><summary>Updated dependencies [639dcb1a2d2116eeb956c7dfc7890b48cbdf9782, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525]:</summary>
  - @rocket.chat/css-in-js@0.33.2
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/fuselage-ui-kit@35.0.0
  - @rocket.chat/ui-avatar@31.0.0
  - @rocket.chat/ui-contexts@35.0.0

  </details>

## 0.7.17-rc.0

### Patch Changes

- <details><summary>Updated dependencies [639dcb1a2d2116eeb956c7dfc7890b48cbdf9782, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525]:</summary>
  - @rocket.chat/css-in-js@0.33.2-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/fuselage-ui-kit@35.0.0-rc.0
  - @rocket.chat/ui-contexts@35.0.0-rc.0
  - @rocket.chat/ui-avatar@31.0.0-rc.0

  </details>

## 0.7.16

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba]:</summary>
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/fuselage-ui-kit@34.0.0
  - @rocket.chat/ui-avatar@30.0.0
  - @rocket.chat/ui-contexts@34.0.0

  </details>

## 0.7.16-rc.0

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba]:</summary>
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/ui-contexts@34.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@34.0.0-rc.0
  - @rocket.chat/ui-avatar@30.0.0-rc.0

  </details>

## 0.7.15

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 8d8cd01d0a4e6872ed543320c966efd52140e884, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17]:</summary>
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/fuselage-ui-kit@33.0.0
  - @rocket.chat/ui-avatar@29.0.0
  - @rocket.chat/ui-contexts@33.0.0

  </details>

## 0.7.15-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 8d8cd01d0a4e6872ed543320c966efd52140e884, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17]:</summary>
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/fuselage-ui-kit@33.0.0-rc.0
  - @rocket.chat/ui-contexts@33.0.0-rc.0
  - @rocket.chat/ui-avatar@29.0.0-rc.0

  </details>

## 0.7.14

### Patch Changes

- <details><summary>Updated dependencies [7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/fuselage-ui-kit@32.0.0
  - @rocket.chat/ui-avatar@28.0.0
  - @rocket.chat/ui-contexts@32.0.0

  </details>

## 0.7.14-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/ui-contexts@32.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@32.0.0-rc.0
  - @rocket.chat/ui-avatar@28.0.0-rc.0

  </details>

## 0.7.13

### Patch Changes

- <details><summary>Updated dependencies [12897e25d0dc25b7373f5264d38f38a5a7444257]:</summary>
  - @rocket.chat/core-typings@8.5.0
  - @rocket.chat/fuselage-ui-kit@31.0.0
  - @rocket.chat/ui-avatar@27.0.0
  - @rocket.chat/ui-contexts@31.0.0

  </details>

## 0.7.13-rc.0

### Patch Changes

- <details><summary>Updated dependencies [ae9f740d6af20557eac61b4af902c868b4132b49, 12897e25d0dc25b7373f5264d38f38a5a7444257]:</summary>
  - @rocket.chat/core-typings@8.5.0-rc.0
  - @rocket.chat/fuselage-ui-kit@31.0.0-rc.0
  - @rocket.chat/ui-contexts@31.0.0-rc.0
  - @rocket.chat/ui-avatar@27.0.0-rc.0

  </details>

## 0.7.12

### Patch Changes

- <details><summary>Updated dependencies [278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/fuselage-ui-kit@30.0.0
  - @rocket.chat/ui-avatar@26.0.0
  - @rocket.chat/ui-contexts@30.0.0

  </details>

## 0.7.12-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/fuselage-ui-kit@30.0.0-rc.2
  - @rocket.chat/ui-avatar@26.0.0-rc.2
  - @rocket.chat/ui-contexts@30.0.0-rc.2

  </details>

## 0.7.12-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@30.0.0-rc.1
  - @rocket.chat/fuselage-ui-kit@30.0.0-rc.1
  - @rocket.chat/ui-avatar@26.0.0-rc.1
  - @rocket.chat/core-typings@8.4.0-rc.1

  </details>

## 0.7.11

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/fuselage-ui-kit@29.0.2
  - @rocket.chat/ui-avatar@25.0.2
  - @rocket.chat/ui-contexts@29.0.2

  </details>

## 0.7.10

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/fuselage-ui-kit@29.0.1
  - @rocket.chat/ui-avatar@25.0.1
  - @rocket.chat/ui-contexts@29.0.1

  </details>

## 0.7.12-rc.0

### Patch Changes

- <details><summary>Updated dependencies [278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/fuselage-ui-kit@30.0.0-rc.0
  - @rocket.chat/ui-avatar@26.0.0-rc.0
  - @rocket.chat/ui-contexts@30.0.0-rc.0

  </details>

## 0.7.9

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [87f9262af4a543d52642a54e1ef546d509a79e23, 539659af22bc19880eda047dfc0b152472ccb65c, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 43d0cfc6a70e8a31d5f3d24162216dae6b07efdd, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/fuselage-ui-kit@29.0.0
  - @rocket.chat/core-typings@8.3.0
  - @rocket.chat/ui-contexts@29.0.0
  - @rocket.chat/ui-avatar@25.0.0

  </details>

## 0.7.9-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/fuselage-ui-kit@29.0.0-rc.4
  - @rocket.chat/ui-avatar@25.0.0-rc.4
  - @rocket.chat/ui-contexts@29.0.0-rc.4

  </details>

## 0.7.9-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/fuselage-ui-kit@29.0.0-rc.3
  - @rocket.chat/ui-avatar@25.0.0-rc.3
  - @rocket.chat/ui-contexts@29.0.0-rc.3

  </details>

## 0.7.9-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/fuselage-ui-kit@29.0.0-rc.2
  - @rocket.chat/ui-avatar@25.0.0-rc.2
  - @rocket.chat/ui-contexts@29.0.0-rc.2

  </details>

## 0.7.9-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/fuselage-ui-kit@29.0.0-rc.1
  - @rocket.chat/ui-avatar@25.0.0-rc.1
  - @rocket.chat/ui-contexts@29.0.0-rc.1

  </details>

## 0.7.9-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [87f9262af4a543d52642a54e1ef546d509a79e23, 539659af22bc19880eda047dfc0b152472ccb65c, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 43d0cfc6a70e8a31d5f3d24162216dae6b07efdd, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/fuselage-ui-kit@29.0.0-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0
  - @rocket.chat/ui-contexts@29.0.0-rc.0
  - @rocket.chat/ui-avatar@25.0.0-rc.0

  </details>

## 0.7.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/fuselage-ui-kit@28.0.1
  - @rocket.chat/ui-avatar@24.0.1
  - @rocket.chat/ui-contexts@28.0.1

  </details>

## 0.7.7

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34]:</summary>
  - @rocket.chat/core-typings@8.2.0
  - @rocket.chat/fuselage-ui-kit@28.0.0
  - @rocket.chat/ui-avatar@24.0.0
  - @rocket.chat/ui-contexts@28.0.0

  </details>

## 0.7.7-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/fuselage-ui-kit@28.0.0-rc.2
  - @rocket.chat/ui-avatar@24.0.0-rc.2
  - @rocket.chat/ui-contexts@28.0.0-rc.2

  </details>

## 0.7.7-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/fuselage-ui-kit@28.0.0-rc.1
  - @rocket.chat/ui-avatar@24.0.0-rc.1
  - @rocket.chat/ui-contexts@28.0.0-rc.1

  </details>

## 0.7.7-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34]:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.0
  - @rocket.chat/fuselage-ui-kit@28.0.0-rc.0
  - @rocket.chat/ui-avatar@24.0.0-rc.0
  - @rocket.chat/ui-contexts@28.0.0-rc.0

  </details>

## 0.7.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/fuselage-ui-kit@27.0.1
  - @rocket.chat/ui-avatar@23.0.1
  - @rocket.chat/ui-contexts@27.0.1

  </details>

## 0.7.5

### Patch Changes

- <details><summary>Updated dependencies [6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/core-typings@8.1.0
  - @rocket.chat/ui-contexts@27.0.0
  - @rocket.chat/fuselage-ui-kit@27.0.0
  - @rocket.chat/ui-avatar@23.0.0

  </details>

## 0.7.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/fuselage-ui-kit@27.0.0-rc.2
  - @rocket.chat/ui-avatar@23.0.0-rc.2
  - @rocket.chat/ui-contexts@27.0.0-rc.2

  </details>

## 0.7.5-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/ui-contexts@27.0.0-rc.1
- @rocket.chat/fuselage-ui-kit@27.0.0-rc.1
- @rocket.chat/ui-avatar@23.0.0-rc.1
- @rocket.chat/core-typings@8.1.0-rc.1

</details>

## 0.7.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.0
  - @rocket.chat/ui-contexts@27.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@27.0.0-rc.0
  - @rocket.chat/ui-avatar@23.0.0-rc.0

  </details>

## 0.7.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@8.0.1
  - @rocket.chat/fuselage-ui-kit@26.0.1
  - @rocket.chat/ui-avatar@22.0.1
  - @rocket.chat/ui-contexts@26.0.1
  </details>

## 0.7.3

### Patch Changes

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 94b87d9ef40647d77fe83f3f84dca46a94515b39, ddc935727e9a7275813006d9dcaa7fe866610844, d3538e7045c41f91b8c561d44e5485ff93b93745, 73d9eb2783176954f42aa2cbeda8abf1d49ac260]:</summary>
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/ui-contexts@26.0.0
  - @rocket.chat/fuselage-ui-kit@26.0.0
  - @rocket.chat/ui-avatar@22.0.0

  </details>

## 0.7.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/fuselage-ui-kit@26.0.0-rc.5
  - @rocket.chat/ui-avatar@22.0.0-rc.5
  - @rocket.chat/ui-contexts@26.0.0-rc.5

  </details>

## 0.7.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/fuselage-ui-kit@26.0.0-rc.4
  - @rocket.chat/ui-avatar@22.0.0-rc.4
  - @rocket.chat/ui-contexts@26.0.0-rc.4

  </details>

## 0.7.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@26.0.0-rc.3
  - @rocket.chat/fuselage-ui-kit@26.0.0-rc.3
  - @rocket.chat/ui-avatar@22.0.0-rc.3
  - @rocket.chat/core-typings@8.0.0-rc.3

  </details>

## 0.7.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/fuselage-ui-kit@26.0.0-rc.2
  - @rocket.chat/ui-avatar@22.0.0-rc.2
  - @rocket.chat/ui-contexts@26.0.0-rc.2

  </details>

## 0.7.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/fuselage-ui-kit@26.0.0-rc.1
  - @rocket.chat/ui-avatar@22.0.0-rc.1
  - @rocket.chat/ui-contexts@26.0.0-rc.1

  </details>

## 0.7.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 94b87d9ef40647d77fe83f3f84dca46a94515b39, ddc935727e9a7275813006d9dcaa7fe866610844, d3538e7045c41f91b8c561d44e5485ff93b93745, 73d9eb2783176954f42aa2cbeda8abf1d49ac260]:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/ui-contexts@26.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@26.0.0-rc.0
  - @rocket.chat/ui-avatar@22.0.0-rc.0

  </details>

## 0.7.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/fuselage-ui-kit@25.0.2
  - @rocket.chat/ui-avatar@21.0.2
  - @rocket.chat/ui-contexts@25.0.2

  </details>

## 0.7.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/fuselage-ui-kit@25.0.1
  - @rocket.chat/ui-avatar@21.0.1
  - @rocket.chat/ui-contexts@25.0.1

  </details>

## 0.7.0

### Minor Changes

- ([#37398](https://github.com/RocketChat/Rocket.Chat/pull/37398)) Adds new elements for building apps (ui-kit): `icon` (block element), `icon_button` (block element) and `info_card` (layout block).

### Patch Changes

- <details><summary>Updated dependencies [31ab78f0d4648b2ba99513ffce737d52ee34fe7f, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 44ca3b111f13ac1816a82ab0e4720e9886769c34, 99255057f27b9d854a89da815681a03d0776f846, 65fbcbed9f64004b953dd9d4182b3fccb8147339]:</summary>
  - @rocket.chat/ui-contexts@25.0.0
  - @rocket.chat/core-typings@7.13.0
  - @rocket.chat/fuselage-ui-kit@25.0.0
  - @rocket.chat/ui-avatar@21.0.0

  </details>

## 0.7.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/fuselage-ui-kit@25.0.0-rc.2
  - @rocket.chat/ui-avatar@21.0.0-rc.2
  - @rocket.chat/ui-contexts@25.0.0-rc.2

  </details>

## 0.7.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/fuselage-ui-kit@25.0.0-rc.1
  - @rocket.chat/ui-avatar@21.0.0-rc.1
  - @rocket.chat/ui-contexts@25.0.0-rc.1
  </details>

## 0.7.0-rc.0

### Minor Changes

- ([#37398](https://github.com/RocketChat/Rocket.Chat/pull/37398)) Adds new elements for building apps (ui-kit): `icon` (block element), `icon_button` (block element) and `info_card` (layout block).

### Patch Changes

- <details><summary>Updated dependencies [31ab78f0d4648b2ba99513ffce737d52ee34fe7f, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 44ca3b111f13ac1816a82ab0e4720e9886769c34, 99255057f27b9d854a89da815681a03d0776f846, 65fbcbed9f64004b953dd9d4182b3fccb8147339]:</summary>
  - @rocket.chat/ui-contexts@25.0.0-rc.0
  - @rocket.chat/core-typings@7.13.0-rc.0
  - @rocket.chat/fuselage-ui-kit@25.0.0-rc.0
  - @rocket.chat/ui-avatar@21.0.0-rc.0

## 0.6.34

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/fuselage-ui-kit@24.0.2
  - @rocket.chat/ui-avatar@20.0.2
  - @rocket.chat/ui-contexts@24.0.2
  </details>

## 0.6.33

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.1
  - @rocket.chat/fuselage-ui-kit@24.0.1
  - @rocket.chat/ui-avatar@20.0.1
  - @rocket.chat/ui-contexts@24.0.1

  </details>

## 0.6.32

### Patch Changes

- <details><summary>Updated dependencies [a25e88c06cafdbe3baf7a40e3bffe3aed5a81cf6, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/ui-contexts@24.0.0
  - @rocket.chat/core-typings@7.12.0
  - @rocket.chat/fuselage-ui-kit@24.0.0
  - @rocket.chat/ui-avatar@20.0.0

  </details>

## 0.6.32-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/fuselage-ui-kit@24.0.0-rc.4
  - @rocket.chat/ui-avatar@20.0.0-rc.4
  - @rocket.chat/ui-contexts@24.0.0-rc.4

  </details>

## 0.6.32-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/fuselage-ui-kit@24.0.0-rc.3
  - @rocket.chat/ui-avatar@20.0.0-rc.3
  - @rocket.chat/ui-contexts@24.0.0-rc.3

  </details>

## 0.6.32-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/fuselage-ui-kit@24.0.0-rc.2
  - @rocket.chat/ui-avatar@20.0.0-rc.2
  - @rocket.chat/ui-contexts@24.0.0-rc.2

  </details>

## 0.6.32-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/fuselage-ui-kit@24.0.0-rc.1
  - @rocket.chat/ui-avatar@20.0.0-rc.1
  - @rocket.chat/ui-contexts@24.0.0-rc.1

  </details>

## 0.6.32-rc.0

### Patch Changes

- <details><summary>Updated dependencies [a25e88c06cafdbe3baf7a40e3bffe3aed5a81cf6, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/ui-contexts@24.0.0-rc.0
  - @rocket.chat/core-typings@7.12.0-rc.0
  - @rocket.chat/fuselage-ui-kit@24.0.0-rc.0
  - @rocket.chat/ui-avatar@20.0.0-rc.0

  </details>

## 0.6.31

### Patch Changes

- ([#36207](https://github.com/RocketChat/Rocket.Chat/pull/36207)) Introduces the Outbound Message feature to Omnichannel, allowing organizations to initiate proactive communication with contacts through their preferred messaging channel directly from Rocket.Chat

- <details><summary>Updated dependencies [feba290fc403de27efb6bb9a571bec43413e976a, b0a4602a4461200b9872b2b073ec56fa55ecb466, c6ef437d9071dbd8c08152984dc39542b1ae7306]:</summary>
  - @rocket.chat/ui-contexts@23.0.0
  - @rocket.chat/fuselage-ui-kit@23.0.0
  - @rocket.chat/ui-avatar@19.0.0
  - @rocket.chat/core-typings@7.11.0

  </details>

## 0.6.31-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.7
  - @rocket.chat/ui-avatar@19.0.0-rc.7
  - @rocket.chat/ui-contexts@23.0.0-rc.7

  </details>

## 0.6.31-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.6
  - @rocket.chat/ui-avatar@19.0.0-rc.6
  - @rocket.chat/ui-contexts@23.0.0-rc.6

  </details>

## 0.6.30-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.5
  - @rocket.chat/ui-avatar@19.0.0-rc.5
  - @rocket.chat/ui-contexts@23.0.0-rc.5

  </details>

## 0.6.30-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.4
  - @rocket.chat/ui-avatar@19.0.0-rc.4
  - @rocket.chat/ui-contexts@23.0.0-rc.4

  </details>

## 0.6.30-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.3
  - @rocket.chat/ui-avatar@19.0.0-rc.3
  - @rocket.chat/ui-contexts@23.0.0-rc.3

  </details>

## 0.6.30-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.2
  - @rocket.chat/ui-avatar@19.0.0-rc.2
  - @rocket.chat/ui-contexts@23.0.0-rc.2

  </details>

## 0.6.29-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.1
  - @rocket.chat/ui-avatar@19.0.0-rc.1
  - @rocket.chat/ui-contexts@23.0.0-rc.1

  </details>

## 0.6.29-rc.0

### Patch Changes

- ([#36207](https://github.com/RocketChat/Rocket.Chat/pull/36207)) Introduces the Outbound Message feature to Omnichannel, allowing organizations to initiate proactive communication with contacts through their preferred messaging channel directly from Rocket.Chat

- <details><summary>Updated dependencies [feba290fc403de27efb6bb9a571bec43413e976a, b0a4602a4461200b9872b2b073ec56fa55ecb466, c6ef437d9071dbd8c08152984dc39542b1ae7306]:</summary>
  - @rocket.chat/ui-contexts@23.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@23.0.0-rc.0
  - @rocket.chat/ui-avatar@19.0.0-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0

  </details>

## 0.6.30

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.2
  - @rocket.chat/fuselage-ui-kit@22.0.2
  - @rocket.chat/ui-avatar@18.0.2
  - @rocket.chat/ui-contexts@22.0.2

  </details>

## 0.6.29

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/core-typings@7.10.1
    - @rocket.chat/fuselage-ui-kit@22.0.1
    - @rocket.chat/ui-avatar@18.0.1
    - @rocket.chat/ui-contexts@22.0.1
  </details>

## 0.6.28

### Patch Changes

- <details><summary>Updated dependencies [17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/core-typings@7.10.0
  - @rocket.chat/ui-contexts@22.0.0
  - @rocket.chat/fuselage-ui-kit@22.0.0
  - @rocket.chat/ui-avatar@18.0.0

  </details>

## 0.6.28-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.6
  - @rocket.chat/fuselage-ui-kit@22.0.0-rc.6
  - @rocket.chat/ui-avatar@18.0.0-rc.6
  - @rocket.chat/ui-contexts@22.0.0-rc.6

  </details>

## 0.6.28-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.5
  - @rocket.chat/fuselage-ui-kit@22.0.0-rc.5
  - @rocket.chat/ui-avatar@18.0.0-rc.5
  - @rocket.chat/ui-contexts@22.0.0-rc.5
  </details>

## 0.6.25-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.4
  - @rocket.chat/fuselage-ui-kit@22.0.0-rc.4
  - @rocket.chat/ui-avatar@18.0.0-rc.4
  - @rocket.chat/ui-contexts@22.0.0-rc.4
  </details>

## 0.6.25-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.3
  - @rocket.chat/fuselage-ui-kit@22.0.0-rc.3
  - @rocket.chat/ui-avatar@18.0.0-rc.3
  - @rocket.chat/ui-contexts@22.0.0-rc.3
  </details>

## 0.6.25-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.2
  - @rocket.chat/fuselage-ui-kit@22.0.0-rc.2
  - @rocket.chat/ui-avatar@18.0.0-rc.2
  - @rocket.chat/ui-contexts@22.0.0-rc.2

  </details>

## 0.6.25-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.1
  - @rocket.chat/fuselage-ui-kit@22.0.0-rc.1
  - @rocket.chat/ui-avatar@18.0.0-rc.1
  - @rocket.chat/ui-contexts@22.0.0-rc.1

  </details>

## 0.6.25-rc.0

### Patch Changes

- <details><summary>Updated dependencies [17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.0
  - @rocket.chat/ui-contexts@22.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@22.0.0-rc.0
  - @rocket.chat/ui-avatar@18.0.0-rc.0

  </details>

## 0.6.27

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.3
  - @rocket.chat/fuselage-ui-kit@21.0.3
  - @rocket.chat/ui-avatar@17.0.3
  - @rocket.chat/ui-contexts@21.0.3
  </details>

## 0.6.26

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.2
  - @rocket.chat/fuselage-ui-kit@21.0.2
  - @rocket.chat/ui-avatar@17.0.2
  - @rocket.chat/ui-contexts@21.0.2
  </details>

## 0.6.25

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/core-typings@7.9.1
    - @rocket.chat/fuselage-ui-kit@21.0.1
    - @rocket.chat/ui-avatar@17.0.1
    - @rocket.chat/ui-contexts@21.0.1
  </details>

## 0.6.24

### Patch Changes

- <details><summary>Updated dependencies [2cec8acd5beddf5ad0c67c29fe632487cb82b026, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/core-typings@7.9.0
  - @rocket.chat/ui-contexts@21.0.0
  - @rocket.chat/fuselage-ui-kit@21.0.0
  - @rocket.chat/ui-avatar@17.0.0

  </details>

## 0.6.24-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.2
  - @rocket.chat/fuselage-ui-kit@21.0.0-rc.2
  - @rocket.chat/ui-avatar@17.0.0-rc.2
  - @rocket.chat/ui-contexts@21.0.0-rc.2
  </details>

## 0.6.24-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.1
  - @rocket.chat/fuselage-ui-kit@21.0.0-rc.1
  - @rocket.chat/ui-avatar@17.0.0-rc.1
  - @rocket.chat/ui-contexts@21.0.0-rc.1

  </details>

## 0.6.24-rc.0

### Patch Changes

- <details><summary>Updated dependencies [2cec8acd5beddf5ad0c67c29fe632487cb82b026, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.0
  - @rocket.chat/ui-contexts@21.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@21.0.0-rc.0
  - @rocket.chat/ui-avatar@17.0.0-rc.0
    </details>

## 0.6.23

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.3
  - @rocket.chat/fuselage-ui-kit@20.0.3
  - @rocket.chat/ui-contexts@20.0.3
  - @rocket.chat/ui-avatar@16.0.3
    </details>

## 0.6.22

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.2
  - @rocket.chat/fuselage-ui-kit@20.0.2
  - @rocket.chat/ui-contexts@20.0.2
  - @rocket.chat/ui-avatar@16.0.2

  </details>

## 0.6.21

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.1
  - @rocket.chat/fuselage-ui-kit@20.0.1
  - @rocket.chat/ui-contexts@20.0.1
  - @rocket.chat/ui-avatar@16.0.1

  </details>

## 0.6.20

### Patch Changes

- <details><summary>Updated dependencies [3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/core-typings@7.8.0
  - @rocket.chat/ui-contexts@20.0.0
  - @rocket.chat/fuselage-ui-kit@20.0.0
  - @rocket.chat/ui-avatar@16.0.0

  </details>

## 0.6.20-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.9
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.9
  - @rocket.chat/ui-contexts@20.0.0-rc.9
  - @rocket.chat/ui-avatar@16.0.0-rc.9

  </details>

## 0.6.17-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.8
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.8
  - @rocket.chat/ui-contexts@20.0.0-rc.8
  - @rocket.chat/ui-avatar@16.0.0-rc.8

  </details>

## 0.6.17-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.7
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.7
  - @rocket.chat/ui-contexts@20.0.0-rc.7
  - @rocket.chat/ui-avatar@16.0.0-rc.7

  </details>

## 0.6.17-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.6
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.6
  - @rocket.chat/ui-contexts@20.0.0-rc.6
  - @rocket.chat/ui-avatar@16.0.0-rc.6

  </details>

## 0.6.17-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.5
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.5
  - @rocket.chat/ui-contexts@20.0.0-rc.5
  - @rocket.chat/ui-avatar@16.0.0-rc.5

  </details>

## 0.6.17-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.4
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.4
  - @rocket.chat/ui-contexts@20.0.0-rc.4
  - @rocket.chat/ui-avatar@16.0.0-rc.4

  </details>

## 0.6.17-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.3
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.3
  - @rocket.chat/ui-avatar@16.0.0-rc.3
  - @rocket.chat/core-typings@7.8.0-rc.3

  </details>

## 0.6.17-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.2
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.2
  - @rocket.chat/ui-contexts@20.0.0-rc.2
  - @rocket.chat/ui-avatar@16.0.0-rc.2

  </details>

## 0.6.17-rc.1

## 0.6.20-rc.1

### Patch Changes

- @rocket.chat/core-typings@7.8.0-rc.1
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.1
  - @rocket.chat/ui-contexts@20.0.0-rc.1
  - @rocket.chat/ui-avatar@16.0.0-rc.1
  </details>

## 0.6.17-rc.0

### Patch Changes

- <details><summary>Updated dependencies [3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.0
  - @rocket.chat/ui-contexts@20.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@20.0.0-rc.0
  - @rocket.chat/ui-avatar@16.0.0-rc.0

- <details><summary>Updated dependencies []:</summary>
  </details>

## 0.6.19

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.4
  - @rocket.chat/fuselage-ui-kit@19.0.4
  - @rocket.chat/ui-contexts@19.0.4
  - @rocket.chat/ui-avatar@15.0.4
  </details>

## 0.6.18

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.3
  - @rocket.chat/fuselage-ui-kit@19.0.3
  - @rocket.chat/ui-contexts@19.0.3
  - @rocket.chat/ui-avatar@15.0.3

  </details>

## 0.6.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.2
  - @rocket.chat/fuselage-ui-kit@19.0.2
  - @rocket.chat/ui-avatar@15.0.2
  - @rocket.chat/core-typings@7.7.2

  </details>

## 0.6.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.1
  - @rocket.chat/fuselage-ui-kit@19.0.1
  - @rocket.chat/ui-avatar@15.0.1
  - @rocket.chat/core-typings@7.7.1

  </details>

## 0.6.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0
  - @rocket.chat/core-typings@7.7.0
  - @rocket.chat/fuselage-ui-kit@19.0.0
  - @rocket.chat/ui-avatar@15.0.0

  </details>

## 0.6.15-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.6
  - @rocket.chat/fuselage-ui-kit@19.0.0-rc.6
  - @rocket.chat/ui-contexts@19.0.0-rc.6
  - @rocket.chat/ui-avatar@15.0.0-rc.6

  </details>

## 0.6.15-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.5
  - @rocket.chat/fuselage-ui-kit@19.0.0-rc.5
  - @rocket.chat/ui-contexts@19.0.0-rc.5
  - @rocket.chat/ui-avatar@15.0.0-rc.5

  </details>

## 0.6.15-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1-rc.4
  - @rocket.chat/fuselage-ui-kit@19.0.0-rc.4
  - @rocket.chat/ui-contexts@19.0.0-rc.4
  - @rocket.chat/ui-avatar@15.0.0-rc.4

  </details>

## 0.6.15-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.3
  - @rocket.chat/fuselage-ui-kit@19.0.0-rc.3
  - @rocket.chat/ui-contexts@19.0.0-rc.3
  - @rocket.chat/ui-avatar@15.0.0-rc.3
  </details>

## 0.6.15-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@7.7.0-rc.2
  - @rocket.chat/fuselage-ui-kit@19.0.0-rc.2
  - @rocket.chat/ui-contexts@19.0.0-rc.2
  - @rocket.chat/ui-avatar@15.0.0-rc.2
  </details>

## 0.6.15-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.1
  - @rocket.chat/fuselage-ui-kit@19.0.0-rc.1
  - @rocket.chat/ui-contexts@19.0.0-rc.1
  - @rocket.chat/ui-avatar@15.0.0-rc.1

  </details>

## 0.6.15-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.0
  - @rocket.chat/core-typings@7.7.0-rc.0
  - @rocket.chat/fuselage-ui-kit@19.0.0-rc.0
  - @rocket.chat/ui-avatar@15.0.0-rc.0

  </details>

## 0.6.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.2
  - @rocket.chat/fuselage-ui-kit@18.0.2
  - @rocket.chat/ui-contexts@18.0.2
  - @rocket.chat/ui-avatar@14.0.2
  </details>

## 0.6.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.1
  - @rocket.chat/fuselage-ui-kit@18.0.1
  - @rocket.chat/ui-contexts@18.0.1
  - @rocket.chat/ui-avatar@14.0.1
  </details>

## 0.6.12

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, 1eeb139158fcd621a2b8d3a7de5bb512e659261d, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4, 4690c55d8e379d0bd5dfa444f3e0a4175e88d8de]:</summary>
  - @rocket.chat/core-typings@7.6.0
  - @rocket.chat/ui-contexts@18.0.0
  - @rocket.chat/fuselage-ui-kit@18.0.0
  - @rocket.chat/ui-avatar@14.0.0

  </details>

## 0.6.12-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.8
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.8
  - @rocket.chat/ui-contexts@18.0.0-rc.8
  - @rocket.chat/ui-avatar@14.0.0-rc.8

  </details>

## 0.6.12-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.7
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.7
  - @rocket.chat/ui-contexts@18.0.0-rc.7
  - @rocket.chat/ui-avatar@14.0.0-rc.7

  </details>

## 0.6.12-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.6
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.6
  - @rocket.chat/ui-contexts@18.0.0-rc.6
  - @rocket.chat/ui-avatar@14.0.0-rc.6

  </details>

## 0.6.12-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.5
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.5
  - @rocket.chat/ui-contexts@18.0.0-rc.5
  - @rocket.chat/ui-avatar@14.0.0-rc.5

  </details>

## 0.6.12-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.4
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.4
  - @rocket.chat/ui-contexts@18.0.0-rc.4
  - @rocket.chat/ui-avatar@14.0.0-rc.4

  </details>

## 0.6.12-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.3
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.3
  - @rocket.chat/ui-contexts@18.0.0-rc.3
  - @rocket.chat/ui-avatar@14.0.0-rc.3

  </details>

## 0.6.12-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.2
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.2
  - @rocket.chat/ui-contexts@18.0.0-rc.2
  - @rocket.chat/ui-avatar@14.0.0-rc.2

  </details>

## 0.6.12-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.1
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.1
  - @rocket.chat/ui-contexts@18.0.0-rc.1
  - @rocket.chat/ui-avatar@14.0.0-rc.1

  </details>

## 0.6.12-rc.0

### Patch Changes

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, 1eeb139158fcd621a2b8d3a7de5bb512e659261d, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4, 4690c55d8e379d0bd5dfa444f3e0a4175e88d8de]:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.0
  - @rocket.chat/ui-contexts@18.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@18.0.0-rc.0
  - @rocket.chat/ui-avatar@14.0.0-rc.0

  </details>

## 0.6.11

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.1
  - @rocket.chat/fuselage-ui-kit@17.0.1
  - @rocket.chat/ui-contexts@17.0.1
  - @rocket.chat/ui-avatar@13.0.1

  </details>

## 0.6.10

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1]:</summary>
  - @rocket.chat/fuselage-ui-kit@17.0.0
  - @rocket.chat/ui-avatar@13.0.0
  - @rocket.chat/ui-contexts@17.0.0
  - @rocket.chat/core-typings@7.5.0

  </details>

## 0.6.10-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.5
  - @rocket.chat/fuselage-ui-kit@17.0.0-rc.5
  - @rocket.chat/ui-contexts@17.0.0-rc.5
  - @rocket.chat/ui-avatar@13.0.0-rc.5

  </details>

## 0.6.10-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.4
  - @rocket.chat/fuselage-ui-kit@17.0.0-rc.4
  - @rocket.chat/ui-contexts@17.0.0-rc.4
  - @rocket.chat/ui-avatar@13.0.0-rc.4

  </details>

## 0.6.10-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.3
  - @rocket.chat/fuselage-ui-kit@17.0.0-rc.3
  - @rocket.chat/ui-contexts@17.0.0-rc.3
  - @rocket.chat/ui-avatar@13.0.0-rc.3

  </details>

## 0.6.10-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.0-rc.2
  - @rocket.chat/fuselage-ui-kit@17.0.0-rc.2
  - @rocket.chat/ui-avatar@13.0.0-rc.2
  - @rocket.chat/core-typings@7.5.0-rc.2

  </details>

## 0.6.10-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.1
  - @rocket.chat/fuselage-ui-kit@17.0.0-rc.1
  - @rocket.chat/ui-contexts@17.0.0-rc.1
  - @rocket.chat/ui-avatar@13.0.0-rc.1

  </details>

## 0.6.10-rc.0

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1]:</summary>
  - @rocket.chat/fuselage-ui-kit@17.0.0-rc.0
  - @rocket.chat/ui-avatar@13.0.0-rc.0
  - @rocket.chat/ui-contexts@17.0.0-rc.0
  - @rocket.chat/core-typings@7.5.0-rc.0

  </details>

## 0.6.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.1
  - @rocket.chat/fuselage-ui-kit@16.0.1
  - @rocket.chat/ui-contexts@16.0.1
  - @rocket.chat/ui-avatar@12.0.1

  </details>

## 0.6.8

### Patch Changes

- <details><summary>Updated dependencies [89964144e042c8d9282b51efd89e1e684077fdd7, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7, 36e90a2eb2f9698f7ba42f6e8429a240114426bf]:</summary>
  - @rocket.chat/fuselage-ui-kit@16.0.0
  - @rocket.chat/core-typings@7.4.0
  - @rocket.chat/ui-contexts@16.0.0
  - @rocket.chat/ui-avatar@12.0.0

  </details>

## 0.6.8-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.5
  - @rocket.chat/fuselage-ui-kit@16.0.0-rc.5
  - @rocket.chat/ui-contexts@16.0.0-rc.5
  - @rocket.chat/ui-avatar@12.0.0-rc.5

  </details>

## 0.6.8-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.4
  - @rocket.chat/fuselage-ui-kit@16.0.0-rc.4
  - @rocket.chat/ui-contexts@16.0.0-rc.4
  - @rocket.chat/ui-avatar@12.0.0-rc.4

  </details>

## 0.6.7-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.3
  - @rocket.chat/fuselage-ui-kit@16.0.0-rc.3
  - @rocket.chat/ui-contexts@16.0.0-rc.3
  - @rocket.chat/ui-avatar@12.0.0-rc.3
  </details>

## 0.6.7-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.2
  - @rocket.chat/fuselage-ui-kit@16.0.0-rc.2
  - @rocket.chat/ui-contexts@16.0.0-rc.2
  - @rocket.chat/ui-avatar@12.0.0-rc.2

  </details>

## 0.6.7-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.1
  - @rocket.chat/fuselage-ui-kit@16.0.0-rc.1
  - @rocket.chat/ui-contexts@16.0.0-rc.1
  - @rocket.chat/ui-avatar@12.0.0-rc.1

  </details>

## 0.6.7-rc.0

### Patch Changes

- <details><summary>Updated dependencies [89964144e042c8d9282b51efd89e1e684077fdd7, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7, 36e90a2eb2f9698f7ba42f6e8429a240114426bf]:</summary>
  - @rocket.chat/fuselage-ui-kit@16.0.0-rc.0
  - @rocket.chat/core-typings@7.4.0-rc.0
  - @rocket.chat/ui-contexts@16.0.0-rc.0
  - @rocket.chat/ui-avatar@12.0.0-rc.0

  </details>

## 0.6.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.3
  - @rocket.chat/fuselage-ui-kit@15.0.3
  - @rocket.chat/ui-contexts@15.0.3
  - @rocket.chat/ui-avatar@11.0.3
  </details>

## 0.6.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.2
  - @rocket.chat/fuselage-ui-kit@15.0.2
  - @rocket.chat/ui-contexts@15.0.2
  - @rocket.chat/ui-avatar@11.0.2

  </details>

## 0.6.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.1
  - @rocket.chat/fuselage-ui-kit@15.0.1
  - @rocket.chat/ui-contexts@15.0.1
  - @rocket.chat/ui-avatar@11.0.1

  </details>

## 0.6.4

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca, 8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944]:</summary>
  - @rocket.chat/fuselage-ui-kit@15.0.0
  - @rocket.chat/ui-contexts@15.0.0
  - @rocket.chat/core-typings@7.3.0
  - @rocket.chat/ui-avatar@11.0.0

  </details>

## 0.6.4-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.5
  - @rocket.chat/fuselage-ui-kit@15.0.0-rc.5
  - @rocket.chat/ui-contexts@15.0.0-rc.5
  - @rocket.chat/ui-avatar@11.0.0-rc.5

  </details>

## 0.6.4-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.4
  - @rocket.chat/fuselage-ui-kit@15.0.0-rc.4
  - @rocket.chat/ui-contexts@15.0.0-rc.4
  - @rocket.chat/ui-avatar@11.0.0-rc.4

  </details>

## 0.6.4-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.3
  - @rocket.chat/fuselage-ui-kit@15.0.0-rc.3
  - @rocket.chat/ui-contexts@15.0.0-rc.3
  - @rocket.chat/ui-avatar@11.0.0-rc.3

  </details>

## 0.6.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.2
  - @rocket.chat/fuselage-ui-kit@15.0.0-rc.2
  - @rocket.chat/ui-contexts@15.0.0-rc.2
  - @rocket.chat/ui-avatar@11.0.0-rc.2

  </details>

## 0.6.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.1
  - @rocket.chat/fuselage-ui-kit@15.0.0-rc.1
  - @rocket.chat/ui-contexts@15.0.0-rc.1
  - @rocket.chat/ui-avatar@11.0.0-rc.1

  </details>

## 0.6.4-rc.0

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca, 8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944]:</summary>
  - @rocket.chat/fuselage-ui-kit@15.0.0-rc.0
  - @rocket.chat/ui-contexts@15.0.0-rc.0
  - @rocket.chat/core-typings@7.3.0-rc.0
  - @rocket.chat/ui-avatar@11.0.0-rc.0

  </details>

## 0.6.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.1
  - @rocket.chat/fuselage-ui-kit@14.0.1
  - @rocket.chat/ui-contexts@14.0.1
  - @rocket.chat/ui-avatar@10.0.1

  </details>

## 0.6.2

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, c43220dcd8c1df86a6143d6553964ad2173903b3, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/fuselage-ui-kit@14.0.0
  - @rocket.chat/core-typings@7.2.0
  - @rocket.chat/ui-contexts@14.0.0
  - @rocket.chat/ui-avatar@10.0.0

  </details>

## 0.6.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.3
  - @rocket.chat/fuselage-ui-kit@14.0.0-rc.3
  - @rocket.chat/ui-contexts@14.0.0-rc.3
  - @rocket.chat/ui-avatar@10.0.0-rc.3

  </details>

## 0.6.2-rc.2

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [c43220dcd8c1df86a6143d6553964ad2173903b3]:</summary>
  - @rocket.chat/fuselage-ui-kit@14.0.0-rc.2
  - @rocket.chat/ui-contexts@14.0.0-rc.2
  - @rocket.chat/core-typings@7.2.0-rc.2
  - @rocket.chat/ui-avatar@10.0.0-rc.2

  </details>

## 0.6.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.1
  - @rocket.chat/fuselage-ui-kit@14.0.0-rc.1
  - @rocket.chat/ui-contexts@14.0.0-rc.1
  - @rocket.chat/ui-avatar@10.0.0-rc.1

  </details>

## 0.6.2-rc.0

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/fuselage-ui-kit@14.0.0-rc.0
  - @rocket.chat/core-typings@7.2.0-rc.0
  - @rocket.chat/ui-contexts@14.0.0-rc.0
  - @rocket.chat/ui-avatar@10.0.0-rc.0

  </details>

## 0.6.1

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0
  - @rocket.chat/fuselage-ui-kit@13.0.0
  - @rocket.chat/ui-contexts@13.0.0
  - @rocket.chat/ui-avatar@9.0.0

  </details>

## 0.6.1-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.3
  - @rocket.chat/fuselage-ui-kit@13.0.0-rc.3
  - @rocket.chat/ui-contexts@13.0.0-rc.3
  - @rocket.chat/ui-avatar@9.0.0-rc.3

  </details>

## 0.6.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.2
  - @rocket.chat/fuselage-ui-kit@13.0.0-rc.2
  - @rocket.chat/ui-contexts@13.0.0-rc.2
  - @rocket.chat/ui-avatar@9.0.0-rc.2

  </details>

## 0.6.1-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.1
  - @rocket.chat/fuselage-ui-kit@13.0.0-rc.1
  - @rocket.chat/ui-contexts@13.0.0-rc.1
  - @rocket.chat/ui-avatar@9.0.0-rc.1

  </details>

## 0.6.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.0
  - @rocket.chat/fuselage-ui-kit@13.0.0-rc.0
  - @rocket.chat/ui-contexts@13.0.0-rc.0
  - @rocket.chat/ui-avatar@9.0.0-rc.0

  </details>

## 0.6.0

### Minor Changes

- ([#33592](https://github.com/RocketChat/Rocket.Chat/pull/33592)) Adds ability to collapse/expand sidebar groups

### Patch Changes

- <details><summary>Updated dependencies [bcacbb1cee, 9274cf4586, b338807d76, 3ea02d3cc1, e3629e065b, 03d148524b, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/core-typings@7.0.0
  - @rocket.chat/fuselage-ui-kit@12.0.0
  - @rocket.chat/ui-avatar@8.0.0
  - @rocket.chat/ui-contexts@12.0.0

  </details>

## 0.6.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.6
  - @rocket.chat/fuselage-ui-kit@12.0.0-rc.6
  - @rocket.chat/ui-contexts@12.0.0-rc.6
  - @rocket.chat/ui-avatar@8.0.0-rc.6

  </details>

## 0.6.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.5
  - @rocket.chat/fuselage-ui-kit@12.0.0-rc.5
  - @rocket.chat/ui-avatar@8.0.0-rc.5
  - @rocket.chat/core-typings@7.0.0-rc.5

  </details>

## 0.6.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.4
  - @rocket.chat/fuselage-ui-kit@12.0.0-rc.4
  - @rocket.chat/ui-contexts@12.0.0-rc.4
  - @rocket.chat/ui-avatar@8.0.0-rc.4

  </details>

## 0.6.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.3
  - @rocket.chat/fuselage-ui-kit@12.0.0-rc.3
  - @rocket.chat/ui-contexts@12.0.0-rc.3
  - @rocket.chat/ui-avatar@8.0.0-rc.3

  </details>

## 0.6.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.2
  - @rocket.chat/fuselage-ui-kit@12.0.0-rc.2
  - @rocket.chat/ui-contexts@12.0.0-rc.2
  - @rocket.chat/ui-avatar@8.0.0-rc.2

  </details>

## 0.6.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.1
  - @rocket.chat/fuselage-ui-kit@12.0.0-rc.1
  - @rocket.chat/ui-contexts@12.0.0-rc.1
  - @rocket.chat/ui-avatar@8.0.0-rc.1

  </details>

## 0.6.0-rc.0

### Minor Changes

- ([#33592](https://github.com/RocketChat/Rocket.Chat/pull/33592)) Adds ability to collapse/expand sidebar groups

### Patch Changes

- <details><summary>Updated dependencies [7726d68374, bcacbb1cee, 9274cf4586, b338807d76, 3ea02d3cc1, e3629e065b, 03d148524b, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@12.0.0-rc.0
  - @rocket.chat/ui-avatar@8.0.0-rc.0
  - @rocket.chat/ui-contexts@12.0.0-rc.0

  </details>

## 0.5.0

### Minor Changes

- ([#32821](https://github.com/RocketChat/Rocket.Chat/pull/32821)) Replaced new `SidebarV2` components under feature preview

### Patch Changes

- <details><summary>Updated dependencies [599762739a, 274f4f5881, cd0d50016e, 78e6ba4820, 927710d778, 12d6307998]:</summary>
  - @rocket.chat/fuselage-ui-kit@11.0.0
  - @rocket.chat/core-typings@6.13.0
  - @rocket.chat/ui-avatar@7.0.0
  - @rocket.chat/ui-contexts@11.0.0

  </details>

## 0.5.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.6
  - @rocket.chat/fuselage-ui-kit@11.0.0-rc.6
  - @rocket.chat/ui-contexts@11.0.0-rc.6
  - @rocket.chat/ui-avatar@7.0.0-rc.6

  </details>

## 0.5.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.5
  - @rocket.chat/fuselage-ui-kit@11.0.0-rc.5
  - @rocket.chat/ui-contexts@11.0.0-rc.5
  - @rocket.chat/ui-avatar@7.0.0-rc.5

  </details>

## 0.5.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.4
  - @rocket.chat/fuselage-ui-kit@11.0.0-rc.4
  - @rocket.chat/ui-contexts@11.0.0-rc.4
  - @rocket.chat/ui-avatar@7.0.0-rc.4

  </details>

## 0.5.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.3
  - @rocket.chat/fuselage-ui-kit@11.0.0-rc.3
  - @rocket.chat/ui-contexts@11.0.0-rc.3
  - @rocket.chat/ui-avatar@7.0.0-rc.3

  </details>

## 0.5.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.2
  - @rocket.chat/fuselage-ui-kit@11.0.0-rc.2
  - @rocket.chat/ui-contexts@11.0.0-rc.2
  - @rocket.chat/ui-avatar@7.0.0-rc.2

  </details>

## 0.5.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@11.0.0-rc.1
  - @rocket.chat/fuselage-ui-kit@11.0.0-rc.1
  - @rocket.chat/ui-avatar@7.0.0-rc.1
  - @rocket.chat/core-typings@6.13.0-rc.1

  </details>

## 0.5.0-rc.0

### Minor Changes

- ([#32821](https://github.com/RocketChat/Rocket.Chat/pull/32821)) Replaced new `SidebarV2` components under feature preview

### Patch Changes

- <details><summary>Updated dependencies [599762739a, 274f4f5881, cd0d50016e, 78e6ba4820, 927710d778, 12d6307998]:</summary>
  - @rocket.chat/fuselage-ui-kit@11.0.0-rc.0
  - @rocket.chat/core-typings@6.13.0-rc.0
  - @rocket.chat/ui-avatar@7.0.0-rc.0
  - @rocket.chat/ui-contexts@11.0.0-rc.0

  </details>

## 0.4.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.1
  - @rocket.chat/ui-contexts@10.0.1
  - @rocket.chat/ui-avatar@6.0.1

  </details>

## 0.4.0

### Minor Changes

- ([#32969](https://github.com/RocketChat/Rocket.Chat/pull/32969)) Upgrades fuselage-toastbar version in order to add pause on hover functionality

### Patch Changes

- ([#32968](https://github.com/RocketChat/Rocket.Chat/pull/32968)) Bumped @rocket.chat/fuselage that fixes the Menu onPointerUp event behavior

- <details><summary>Updated dependencies [8ea6517c4e]:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0
  - @rocket.chat/ui-avatar@6.0.0
  - @rocket.chat/ui-contexts@10.0.0

  </details>

## 0.4.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0-rc.6
  - @rocket.chat/ui-contexts@10.0.0-rc.6
  - @rocket.chat/ui-avatar@6.0.0-rc.6

  </details>

## 0.4.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0-rc.5
  - @rocket.chat/ui-contexts@10.0.0-rc.5
  - @rocket.chat/ui-avatar@6.0.0-rc.5

  </details>

## 0.4.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0-rc.4
  - @rocket.chat/ui-contexts@10.0.0-rc.4
  - @rocket.chat/ui-avatar@6.0.0-rc.4

  </details>

## 0.4.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0-rc.3
  - @rocket.chat/ui-contexts@10.0.0-rc.3
  - @rocket.chat/ui-avatar@6.0.0-rc.3
  </details>

## 0.4.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0-rc.2
  - @rocket.chat/ui-contexts@10.0.0-rc.2
  - @rocket.chat/ui-avatar@6.0.0-rc.2

  </details>

## 0.4.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0-rc.1
  - @rocket.chat/ui-contexts@10.0.0-rc.1
  - @rocket.chat/ui-avatar@6.0.0-rc.1

  </details>

## 0.4.0-rc.0

### Minor Changes

- ([#32969](https://github.com/RocketChat/Rocket.Chat/pull/32969)) Upgrades fuselage-toastbar version in order to add pause on hover functionality

### Patch Changes

- ([#32968](https://github.com/RocketChat/Rocket.Chat/pull/32968)) Bumped @rocket.chat/fuselage that fixes the Menu onPointerUp event behavior

- <details><summary>Updated dependencies [8ea6517c4e]:</summary>
  - @rocket.chat/fuselage-ui-kit@10.0.0-rc.0
  - @rocket.chat/ui-avatar@6.0.0-rc.0
  - @rocket.chat/ui-contexts@10.0.0-rc.0

  </details>

## 0.3.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.2
  - @rocket.chat/ui-contexts@9.0.2
  - @rocket.chat/ui-avatar@5.0.2

  </details>

## 0.3.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.1
  - @rocket.chat/ui-contexts@9.0.1
  - @rocket.chat/ui-avatar@5.0.1

  </details>

## 0.3.3

### Patch Changes

- <details><summary>Updated dependencies [88e5219bd2, 2d89a0c448, 4e8aa575a6, b8e5887fb9]:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0
  - @rocket.chat/ui-contexts@9.0.0
  - @rocket.chat/ui-avatar@5.0.0

  </details>

## 0.3.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0-rc.6
  - @rocket.chat/ui-contexts@9.0.0-rc.6
  - @rocket.chat/ui-avatar@5.0.0-rc.6

  </details>

## 0.3.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0-rc.5
  - @rocket.chat/ui-contexts@9.0.0-rc.5
  - @rocket.chat/ui-avatar@5.0.0-rc.5

  </details>

## 0.3.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0-rc.4
  - @rocket.chat/ui-contexts@9.0.0-rc.4
  - @rocket.chat/ui-avatar@5.0.0-rc.4

  </details>

## 0.3.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0-rc.3
  - @rocket.chat/ui-contexts@9.0.0-rc.3
  - @rocket.chat/ui-avatar@5.0.0-rc.3

  </details>

## 0.3.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0-rc.2
  - @rocket.chat/ui-contexts@9.0.0-rc.2
  - @rocket.chat/ui-avatar@5.0.0-rc.2

  </details>

## 0.3.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0-rc.1
  - @rocket.chat/ui-contexts@9.0.0-rc.1
  - @rocket.chat/ui-avatar@5.0.0-rc.1

  </details>

## 0.3.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [88e5219bd2, 2d89a0c448, 4e8aa575a6, b8e5887fb9]:</summary>
  - @rocket.chat/fuselage-ui-kit@9.0.0-rc.0
  - @rocket.chat/ui-contexts@9.0.0-rc.0
  - @rocket.chat/ui-avatar@5.0.0-rc.0

  </details>

## 0.3.2

### Patch Changes

- <details><summary>Updated dependencies [ca6a9d8de8, ca6a9d8de8, ca6a9d8de8, ca6a9d8de8]:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.2
  - @rocket.chat/ui-contexts@8.0.2
  - @rocket.chat/ui-avatar@4.0.2

  </details>

## 0.3.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.1
  - @rocket.chat/ui-contexts@8.0.1
  - @rocket.chat/ui-avatar@4.0.1

  </details>

## 0.3.0

### Minor Changes

- ([#32604](https://github.com/RocketChat/Rocket.Chat/pull/32604)) Upgrades fuselage-toastbar version in order to add RTL support to the component

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [a565999ae0, 4f72d62aa7]:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0
  - @rocket.chat/ui-contexts@8.0.0
  - @rocket.chat/ui-avatar@4.0.0

  </details>

## 0.3.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.7
  - @rocket.chat/ui-contexts@8.0.0-rc.7
  - @rocket.chat/ui-avatar@4.0.0-rc.7

  </details>

## 0.3.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.6
  - @rocket.chat/ui-contexts@8.0.0-rc.6
  - @rocket.chat/ui-avatar@4.0.0-rc.6

  </details>

## 0.3.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.5
  - @rocket.chat/ui-contexts@8.0.0-rc.5
  - @rocket.chat/ui-avatar@4.0.0-rc.5

  </details>

## 0.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.4
  - @rocket.chat/ui-contexts@8.0.0-rc.4
  - @rocket.chat/ui-avatar@4.0.0-rc.4

  </details>

## 0.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.3
  - @rocket.chat/ui-contexts@8.0.0-rc.3
  - @rocket.chat/ui-avatar@4.0.0-rc.3

  </details>

## 0.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.2
  - @rocket.chat/ui-contexts@8.0.0-rc.2
  - @rocket.chat/ui-avatar@4.0.0-rc.2

  </details>

## 0.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.1
  - @rocket.chat/ui-contexts@8.0.0-rc.1
  - @rocket.chat/ui-avatar@4.0.0-rc.1

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#32604](https://github.com/RocketChat/Rocket.Chat/pull/32604)) Upgrades fuselage-toastbar version in order to add RTL support to the component

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [a565999ae0, 4f72d62aa7]:</summary>
  - @rocket.chat/fuselage-ui-kit@8.0.0-rc.0
  - @rocket.chat/ui-contexts@8.0.0-rc.0
  - @rocket.chat/ui-avatar@4.0.0-rc.0

## 0.2.26

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@7.0.3
  - @rocket.chat/ui-contexts@7.0.3
  - @rocket.chat/ui-avatar@3.0.3

  </details>

## 0.2.25

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@7.0.2
  - @rocket.chat/ui-contexts@7.0.2
  - @rocket.chat/ui-avatar@3.0.2

  </details>

## 0.2.24

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@7.0.1
  - @rocket.chat/ui-contexts@7.0.1
  - @rocket.chat/ui-avatar@3.0.1

  </details>

## 0.2.23

### Patch Changes

- <details><summary>Updated dependencies [6205ef14f0, ee5cdfc367]:</summary>
  - @rocket.chat/fuselage-ui-kit@7.0.0
  - @rocket.chat/ui-contexts@7.0.0
  - @rocket.chat/ui-avatar@3.0.0

  </details>

## 0.2.23-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@7.0.0-rc.2
  - @rocket.chat/ui-contexts@7.0.0-rc.2
  - @rocket.chat/ui-avatar@3.0.0-rc.2

  </details>

## 0.2.23-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/fuselage-ui-kit@7.0.0-rc.1
  - @rocket.chat/ui-contexts@7.0.0-rc.1
  - @rocket.chat/ui-avatar@3.0.0-rc.1

  </details>

## 0.2.23-rc.0

### Patch Changes

- <details><summary>Updated dependencies [6205ef14f0, ee5cdfc367]:</summary>
  - @rocket.chat/fuselage-ui-kit@7.0.0-rc.0
  - @rocket.chat/ui-contexts@7.0.0-rc.0
  - @rocket.chat/ui-avatar@3.0.0-rc.0

  </details>

## 0.2.22

### Patch Changes

- <details><summary>Updated dependencies [b94ca7c30b, c0d54d742a]:</summary>
  - @rocket.chat/fuselage-ui-kit@6.0.0
  - @rocket.chat/ui-contexts@6.0.0
  - @rocket.chat/ui-avatar@2.0.0

  </details>

## 0.2.22-rc.2

### Patch Changes

- <details><summary>Updated dependencies [b94ca7c30b]:</summary>
  - @rocket.chat/fuselage-ui-kit@6.0.0-rc.2
  - @rocket.chat/ui-contexts@6.0.0-rc.2
  - @rocket.chat/ui-avatar@2.0.0-rc.2

  </details>

## 0.2.23-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@6.0.0-rc.1
  - @rocket.chat/fuselage-ui-kit@6.0.0-rc.1
  - @rocket.chat/ui-avatar@2.0.0-rc.1

  </details>

## 0.2.23-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c0d54d742a]:</summary>
  - @rocket.chat/ui-contexts@6.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@6.0.0-rc.0
  - @rocket.chat/ui-avatar@2.0.0-rc.0

## 0.2.22

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.2
  - @rocket.chat/fuselage-ui-kit@5.0.2
  - @rocket.chat/ui-avatar@1.0.2

  </details>

## 0.2.21

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.1
  - @rocket.chat/fuselage-ui-kit@5.0.1
  - @rocket.chat/ui-avatar@1.0.1

  </details>

## 0.2.20

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0
  - @rocket.chat/fuselage-ui-kit@5.0.0
  - @rocket.chat/ui-avatar@1.0.0

  </details>

## 0.2.20-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.4
  - @rocket.chat/fuselage-ui-kit@5.0.0-rc.4
  - @rocket.chat/ui-avatar@1.0.0-rc.4

  </details>

## 0.2.20-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.3
  - @rocket.chat/fuselage-ui-kit@5.0.0-rc.3
  - @rocket.chat/ui-avatar@1.0.0-rc.3

  </details>

## 0.2.20-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.2
  - @rocket.chat/fuselage-ui-kit@5.0.0-rc.2
  - @rocket.chat/ui-avatar@1.0.0-rc.2

  </details>

## 0.2.20-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.1
  - @rocket.chat/fuselage-ui-kit@5.0.0-rc.1
  - @rocket.chat/ui-avatar@1.0.0-rc.1

  </details>

## 0.2.20-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@5.0.0-rc.0
  - @rocket.chat/ui-avatar@1.0.0-rc.0

  </details>

## 0.2.19

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.6
  - @rocket.chat/fuselage-ui-kit@4.0.6

  </details>

## 0.2.18

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.5
  - @rocket.chat/fuselage-ui-kit@4.0.5

  </details>

## 0.2.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.4
  - @rocket.chat/fuselage-ui-kit@4.0.4

  </details>

## 0.2.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.3
  - @rocket.chat/fuselage-ui-kit@4.0.3

  </details>

## 0.2.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.2
  - @rocket.chat/fuselage-ui-kit@4.0.2

  </details>

## 0.2.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.1
  - @rocket.chat/fuselage-ui-kit@4.0.1

  </details>

## 0.2.13

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- <details><summary>Updated dependencies [b223cbde14, b2b0035162]:</summary>
  - @rocket.chat/fuselage-ui-kit@4.0.0
  - @rocket.chat/ui-contexts@4.0.0

  </details>

## 0.2.13-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.0-rc.7
  - @rocket.chat/fuselage-ui-kit@4.0.0-rc.7

  </details>

## 0.2.13-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.0-rc.6
  - @rocket.chat/fuselage-ui-kit@4.0.0-rc.6

  </details>

## 0.2.13-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.0-rc.5
  - @rocket.chat/fuselage-ui-kit@4.0.0-rc.5

  </details>

## 0.2.13-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.4
- @rocket.chat/fuselage-ui-kit@4.0.0-rc.4

## 0.2.13-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.3
- @rocket.chat/fuselage-ui-kit@4.0.0-rc.3

## 0.2.13-rc.2

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.2
- @rocket.chat/fuselage-ui-kit@4.0.0-rc.2

## 0.2.13-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.1
- @rocket.chat/fuselage-ui-kit@4.0.0-rc.1

## 0.2.13-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- Updated dependencies [b223cbde14]
- Updated dependencies [b2b0035162]
  - @rocket.chat/fuselage-ui-kit@4.0.0-rc.0
  - @rocket.chat/ui-contexts@4.0.0-rc.0

## 0.2.12

### Patch Changes

- @rocket.chat/ui-contexts@3.0.3
- @rocket.chat/fuselage-ui-kit@3.0.3

## 0.2.11

### Patch Changes

- @rocket.chat/ui-contexts@3.0.2
- @rocket.chat/fuselage-ui-kit@3.0.2

## 0.2.10

### Patch Changes

- @rocket.chat/ui-contexts@3.0.1
- @rocket.chat/fuselage-ui-kit@3.0.1

## 0.2.9

### Patch Changes

- Updated dependencies [7da1edf866]
  - @rocket.chat/ui-contexts@3.0.0
  - @rocket.chat/fuselage-ui-kit@3.0.0

## 0.2.9-rc.12

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.19
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.19

## 0.2.9-rc.11

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.18
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.18

## 0.2.9-rc.10

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.17
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.17

## 0.2.9-rc.9

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.16
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.16

## 0.2.9-rc.8

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.15
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.15

## 0.2.9-rc.7

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.14
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.14

## 0.2.9-rc.6

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.13
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.13

## 0.2.9-rc.5

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.12
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.12

## 0.2.9-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.11
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.11

## 0.2.9-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.10
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.10

## 0.2.9-rc.2

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.9
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.9

## 0.2.9-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.8
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.8

## 0.2.6-rc.7

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.7
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.7

## 0.2.6-rc.6

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.6
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.6

## 0.2.6-rc.5

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.5
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.5

## 0.2.6-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.4
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.4

## 0.2.6-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.3
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.3

## 0.2.6-rc.2

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.2
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.2

## 0.2.6-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.1
- @rocket.chat/fuselage-ui-kit@3.0.0-rc.1

## 0.2.6-rc.0

### Patch Changes

- Updated dependencies [7da1edf866]
  - @rocket.chat/ui-contexts@3.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@3.0.0-rc.0

## 0.2.8

### Patch Changes

- @rocket.chat/ui-contexts@2.0.8
- @rocket.chat/fuselage-ui-kit@2.0.8

## 0.2.7

### Patch Changes

- @rocket.chat/ui-contexts@2.0.7
- @rocket.chat/fuselage-ui-kit@2.0.7

## 0.2.6

### Patch Changes

- @rocket.chat/ui-contexts@2.0.6
- @rocket.chat/fuselage-ui-kit@2.0.6

## 0.2.5

### Patch Changes

- @rocket.chat/ui-contexts@2.0.5
- @rocket.chat/fuselage-ui-kit@2.0.5

## 0.2.4

### Patch Changes

- @rocket.chat/ui-contexts@2.0.4
- @rocket.chat/fuselage-ui-kit@2.0.4

## 0.2.3

### Patch Changes

- @rocket.chat/ui-contexts@2.0.3
- @rocket.chat/fuselage-ui-kit@2.0.3

## 0.2.2

### Patch Changes

- @rocket.chat/ui-contexts@2.0.2
- @rocket.chat/fuselage-ui-kit@2.0.2

## 0.2.1

### Patch Changes

- @rocket.chat/ui-contexts@2.0.1
- @rocket.chat/fuselage-ui-kit@2.0.1

## 0.2.0

### Minor Changes

- 1246a21648: feat: Add missing variants to UIKit button
- f9a748526d: feat: Adding new UIKit components: Callout, Checkbox, Radio Button, Time Picker, Toast Bar, Toggle Switch, Tab Navigation

### Patch Changes

- dc1d8ce92e: feat(fuselage-ui-kit): Introduce `TabsNavigationBlock`
- Updated dependencies [1246a21648]
- Updated dependencies [f9a748526d]
- Updated dependencies [dc1d8ce92e]
- Updated dependencies [074db3b419]
- Updated dependencies [dce4a829fa]
- Updated dependencies [b8f3d5014f]
  - @rocket.chat/fuselage-ui-kit@2.0.0
  - @rocket.chat/ui-contexts@2.0.0

## 0.2.0-rc.5

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.5
- @rocket.chat/fuselage-ui-kit@2.0.0-rc.5

## 0.2.0-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.4
- @rocket.chat/fuselage-ui-kit@2.0.0-rc.4

## 0.2.0-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.3
- @rocket.chat/fuselage-ui-kit@2.0.0-rc.3

## 0.2.0-rc.2

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.2
- @rocket.chat/fuselage-ui-kit@2.0.0-rc.2

## 0.2.0-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.1
- @rocket.chat/fuselage-ui-kit@2.0.0-rc.1

## 0.2.0-rc.0

### Minor Changes

- 1246a21648: feat: Add missing variants to UIKit button
- f9a748526d: feat: Adding new UIKit components: Callout, Checkbox, Radio Button, Time Picker, Toast Bar, Toggle Switch, Tab Navigation

### Patch Changes

- dc1d8ce92e: feat(fuselage-ui-kit): Introduce `TabsNavigationBlock`
- Updated dependencies [1246a21648]
- Updated dependencies [f9a748526d]
- Updated dependencies [dc1d8ce92e]
- Updated dependencies [074db3b419]
- Updated dependencies [dce4a829fa]
- Updated dependencies [b8f3d5014f]
  - @rocket.chat/fuselage-ui-kit@2.0.0-rc.0
  - @rocket.chat/ui-contexts@2.0.0-rc.0

## 0.1.8

### Patch Changes

- @rocket.chat/ui-contexts@1.0.8
- @rocket.chat/fuselage-ui-kit@1.0.8

## 0.1.7

### Patch Changes

- @rocket.chat/ui-contexts@1.0.7
- @rocket.chat/fuselage-ui-kit@1.0.7

## 0.1.6

### Patch Changes

- @rocket.chat/ui-contexts@1.0.6
- @rocket.chat/fuselage-ui-kit@1.0.6

## 0.1.5

### Patch Changes

- @rocket.chat/ui-contexts@1.0.5
- @rocket.chat/fuselage-ui-kit@1.0.5

## 0.1.4

### Patch Changes

- @rocket.chat/ui-contexts@1.0.4
- @rocket.chat/fuselage-ui-kit@1.0.4

## 0.1.3

### Patch Changes

- @rocket.chat/ui-contexts@1.0.3
- @rocket.chat/fuselage-ui-kit@1.0.3

## 0.1.2

### Patch Changes

- @rocket.chat/ui-contexts@1.0.2
- @rocket.chat/fuselage-ui-kit@1.0.2

## 0.1.1

### Patch Changes

- @rocket.chat/ui-contexts@1.0.1
- @rocket.chat/fuselage-ui-kit@1.0.1

## 0.1.0

### Minor Changes

- dbdf45b0e5: feat: Introduce contextualBar surface renderer for UiKit blocks

### Patch Changes

- Updated dependencies [e14ec50816]
- Updated dependencies [f76d514341]
- Updated dependencies [dbdf45b0e5]
- Updated dependencies [c0fa567246]
  - @rocket.chat/ui-contexts@1.0.0
  - @rocket.chat/fuselage-ui-kit@1.0.0

## 0.1.0-rc.10

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.10
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.10

## 0.1.0-rc.9

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.9
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.9

## 0.1.0-rc.8

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.8
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.8

## 0.1.0-rc.7

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.7
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.7

## 0.1.0-rc.6

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.6
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.6

## 0.1.0-rc.5

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.5
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.5

## 0.1.0-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.4
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.4

## 0.1.0-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.3
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.3

## 0.1.0-rc.2

### Patch Changes

- Updated dependencies [f76d514341]
  - @rocket.chat/ui-contexts@1.0.0-rc.2
  - @rocket.chat/fuselage-ui-kit@1.0.0-rc.2

## 0.1.0-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.1
- @rocket.chat/fuselage-ui-kit@1.0.0-rc.1

## 0.1.0-rc.0

### Minor Changes

- dbdf45b0e5: feat: Introduce contextualBar surface renderer for UiKit blocks

### Patch Changes

- Updated dependencies [e14ec50816]
- Updated dependencies [dbdf45b0e5]
- Updated dependencies [c0fa567246]
  - @rocket.chat/ui-contexts@1.0.0-rc.0
  - @rocket.chat/fuselage-ui-kit@1.0.0-rc.0
