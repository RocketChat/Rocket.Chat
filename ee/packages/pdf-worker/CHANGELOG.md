# @rocket.chat/pdf-worker

## 0.3.39-rc.0

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 704b6bbb90ede761db95da99cb2fd56a918dc24d, 5ce096236dc797e68367d426f381c7ed44a64d5d, 746fc6fe81a3e3654fac431b15871b41ce9b179c, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 65872262bb2e868a9bdfe522d01e6774b4cca308, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, 21c641fc23169830ff923a19268b1d896208a46d]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/fuselage-tokens@0.38.0-rc.0

  </details>

## 0.3.38

### Patch Changes

- ([#43267](https://github.com/RocketChat/Rocket.Chat/pull/43267)) Fixes livechat transcript PDFs leaving out the text of messages that contain formatting the PDF cannot draw, such as quotes, tables, task lists, nested lists or timestamps; those messages now show their original text

- <details><summary>Updated dependencies [fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, 46cba6391140d334aecbe764a0fc3341feb27ce9, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage-tokens@0.37.0
  - @rocket.chat/core-typings@9.1.0

  </details>

## 0.3.38-rc.0

### Patch Changes

- ([#43267](https://github.com/RocketChat/Rocket.Chat/pull/43267)) Fixes livechat transcript PDFs leaving out the text of messages that contain formatting the PDF cannot draw, such as quotes, tables, task lists, nested lists or timestamps; those messages now show their original text

- <details><summary>Updated dependencies [fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, 46cba6391140d334aecbe764a0fc3341feb27ce9, 25a232e58bd49fa2cbad86f13a8e935c0a703170, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage-tokens@0.37.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0

  </details>

## 0.3.37

### Patch Changes

- ([#42363](https://github.com/RocketChat/Rocket.Chat/pull/42363)) Updates the native emoji set to Emoji 17.0 (emojibase 17), adding the newly released emojis to the emoji picker, shortcodes, PDF chat transcripts and federated reactions

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/fuselage-tokens@0.36.0

  </details>

## 0.3.37-rc.0

### Patch Changes

- ([#42363](https://github.com/RocketChat/Rocket.Chat/pull/42363)) Updates the native emoji set to Emoji 17.0 (emojibase 17), adding the newly released emojis to the emoji picker, shortcodes, PDF chat transcripts and federated reactions

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/fuselage-tokens@0.36.0-rc.0

  </details>

## 0.3.36

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba]:</summary>
  - @rocket.chat/core-typings@8.8.0

  </details>

## 0.3.36-rc.0

### Patch Changes

- ([#41653](https://github.com/RocketChat/Rocket.Chat/pull/41653)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.8, `ws` to 8.21.3, `nodemailer` to 9.0.5, `mailparser` to 3.9.15, `google-libphonenumber` to 3.2.46, `twitter-api-v2` to 1.29.1, `ip-range-check` to 0.2.1, `esbuild` to 0.28.2, `@octokit/core` to 7.0.7 and `@octokit/plugin-throttling` to 11.0.5, plus build and test tooling (`@swc/core`, `ts-jest`, `rollup`, `html-webpack-plugin`, `@vitejs/plugin-react`, `@testing-library/user-event`, and the `@types/*` packages). No behavior changes are expected.

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba]:</summary>
  - @rocket.chat/core-typings@8.8.0-rc.0

  </details>

## 0.3.35

### Patch Changes

- <details><summary>Updated dependencies [278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/core-typings@8.4.0

  </details>

## 0.3.35-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2

  </details>

## 0.3.35-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.1

  </details>

## 0.3.34

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.2

  </details>

## 0.3.33

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1

  </details>

## 0.3.35-rc.0

### Patch Changes

- <details><summary>Updated dependencies [278b84f78360e53792a2e5d7620615039a0e15e9, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 8c0e16ca29b393cfa50b425520db48ba5a74f678]:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.0

  </details>

## 0.3.32

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [539659af22bc19880eda047dfc0b152472ccb65c, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/core-typings@8.3.0

  </details>

## 0.3.32-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4

  </details>

## 0.3.32-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3

  </details>

## 0.3.32-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2

  </details>

## 0.3.32-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1

  </details>

## 0.3.32-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [539659af22bc19880eda047dfc0b152472ccb65c, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, d83a1a9753464ee916845b3c88757bbcf76884a5, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.0

  </details>

## 0.3.31

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1

  </details>

## 0.3.30

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34]:</summary>
  - @rocket.chat/core-typings@8.2.0

  </details>

## 0.3.30-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2

  </details>

## 0.3.30-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1

  </details>

## 0.3.30-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34]:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.0

  </details>

## 0.3.29

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1

  </details>

## 0.3.28

### Patch Changes

- ([#38064](https://github.com/RocketChat/Rocket.Chat/pull/38064)) Fixes broken chat transcript when there are more than one file per message

- <details><summary>Updated dependencies [6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/core-typings@8.1.0

  </details>

## 0.3.28-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.2

  </details>

## 0.3.28-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.1
  </details>

## 0.3.28-rc.0

### Patch Changes

- ([#38064](https://github.com/RocketChat/Rocket.Chat/pull/38064)) Fixes broken chat transcript when there are more than one file per message

- <details><summary>Updated dependencies [6654c5b481f91bdcb03d68ee0f3a12d58201137e]:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.0

  </details>

## 0.3.27

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.1
  </details>

## 0.3.26

### Patch Changes

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ddc935727e9a7275813006d9dcaa7fe866610844, 73d9eb2783176954f42aa2cbeda8abf1d49ac260]:</summary>
  - @rocket.chat/core-typings@8.0.0

  </details>

## 0.3.26-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5

  </details>

## 0.3.26-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4

  </details>

## 0.3.26-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.3

  </details>

## 0.3.26-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2

  </details>

## 0.3.26-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1

  </details>

## 0.3.26-rc.0

### Patch Changes

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ddc935727e9a7275813006d9dcaa7fe866610844, 73d9eb2783176954f42aa2cbeda8abf1d49ac260]:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.0

  </details>

## 0.3.25

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.2

  </details>

## 0.3.24

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1

  </details>

## 0.3.23

### Patch Changes

- <details><summary>Updated dependencies [7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339]:</summary>
  - @rocket.chat/core-typings@7.13.0

  </details>

## 0.3.23-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2

  </details>

## 0.3.23-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  </details>

## 0.3.23-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339]:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.0

  </details>

## 0.3.22

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  </details>

## 0.3.21

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.1

  </details>

## 0.3.20

### Patch Changes

- <details><summary>Updated dependencies [d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/core-typings@7.12.0

  </details>

## 0.3.20-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4

  </details>

## 0.3.20-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3

  </details>

## 0.3.20-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2

  </details>

## 0.3.20-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1

  </details>

## 0.3.20-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.0

  </details>

## 0.3.19

### Patch Changes

- <details><summary>Updated dependencies [b0a4602a4461200b9872b2b073ec56fa55ecb466]:</summary>
  - @rocket.chat/core-typings@7.11.0

  </details>

## 0.3.19-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7

  </details>

## 0.3.19-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6

  </details>

## 0.3.18-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5

  </details>

## 0.3.18-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4

  </details>

## 0.3.18-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3

  </details>

## 0.3.18-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  </details>

## 0.3.18-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1

  </details>

## 0.3.18-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b0a4602a4461200b9872b2b073ec56fa55ecb466]:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.0

  </details>

## 0.3.18

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.2

  </details>

## 0.3.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.1
  </details>

## 0.3.16

### Patch Changes

- <details><summary>Updated dependencies [17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/core-typings@7.10.0

  </details>

## 0.3.16-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.6

  </details>

## 0.3.16-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.5
  </details>

## 0.3.13-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.4
  </details>

## 0.3.13-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.3
  </details>

## 0.3.13-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.2

  </details>

## 0.3.13-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.1

  </details>

## 0.3.13-rc.0

### Patch Changes

- <details><summary>Updated dependencies [17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.0

  </details>

## 0.3.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.3
  </details>

## 0.3.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.2
  </details>

## 0.3.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.1
  </details>

## 0.3.12

### Patch Changes

- <details><summary>Updated dependencies [2cec8acd5beddf5ad0c67c29fe632487cb82b026, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/core-typings@7.9.0

  </details>

## 0.3.12-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.2
  </details>

## 0.3.12-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.1

  </details>

## 0.3.12-rc.0

### Patch Changes

- <details><summary>Updated dependencies [2cec8acd5beddf5ad0c67c29fe632487cb82b026, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a]:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.0

## 0.3.11

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.3

  </details>

## 0.3.10

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.2

  </details>

## 0.3.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.1

  </details>

## 0.3.8

### Patch Changes

- <details><summary>Updated dependencies [3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/core-typings@7.8.0

  </details>

## 0.3.8-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.9

  </details>

## 0.3.5-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.8

  </details>

## 0.3.5-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.7

  </details>

## 0.3.5-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.6

  </details>

## 0.3.5-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.5

  </details>

## 0.3.5-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.4

  </details>

## 0.3.5-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.3

  </details>

## 0.3.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.2

  </details>

## 0.3.5-rc.1

## 0.3.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.1
  </details>

## 0.3.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.0
    </details>

## 0.3.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.4
  </details>

## 0.3.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.3

  </details>

## 0.3.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.2

  </details>

## 0.3.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1

  </details>

## 0.3.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0

  </details>

## 0.3.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.6

  </details>

## 0.3.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.5

  </details>

## 0.3.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1-rc.4

  </details>

## 0.3.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.3
  </details>

## 0.3.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@7.7.0-rc.2
  </details>

## 0.3.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.1

  </details>

## 0.3.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.0

  </details>

## 0.3.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.2
  </details>

## 0.3.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@7.6.1

</details>

## 0.3.0

### Minor Changes

- ([#35721](https://github.com/RocketChat/Rocket.Chat/pull/35721)) Enhances the `/api/apps/installed` and `/api/apps/:id/status` endpoints so they get apps' status across the cluster in High-Availability and Microservices deployments

### Patch Changes

- ([#35705](https://github.com/RocketChat/Rocket.Chat/pull/35705)) Fixes an issue with PDF generation process that caused the server to hang when a single message consisted of too many (+30) markdown elements and was followed and preceded by more messages.

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0

  </details>

## 0.3.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.8

  </details>

## 0.3.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.7

  </details>

## 0.3.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.6

  </details>

## 0.3.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.5

  </details>

## 0.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.4

  </details>

## 0.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.3

  </details>

## 0.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.2

  </details>

## 0.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.1

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#35721](https://github.com/RocketChat/Rocket.Chat/pull/35721)) Enhances the `/api/apps/installed` and `/api/apps/:id/status` endpoints so they get apps' status across the cluster in High-Availability and Microservices deployments

### Patch Changes

- ([#35705](https://github.com/RocketChat/Rocket.Chat/pull/35705)) Fixes an issue with PDF generation process that caused the server to hang when a single message consisted of too many (+30) markdown elements and was followed and preceded by more messages.

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.0

  </details>

## 0.2.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.1

  </details>

## 0.2.16

### Patch Changes

- <details><summary>Updated dependencies [25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1]:</summary>
  - @rocket.chat/core-typings@7.5.0

  </details>

## 0.2.16-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.5

  </details>

## 0.2.16-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.4

  </details>

## 0.2.16-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.3

  </details>

## 0.2.16-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.2

  </details>

## 0.2.16-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.1

  </details>

## 0.2.16-rc.0

### Patch Changes

- <details><summary>Updated dependencies [25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1]:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.0

  </details>

## 0.2.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.1

  </details>

## 0.2.14

### Patch Changes

- ([#35215](https://github.com/RocketChat/Rocket.Chat/pull/35215)) Fixes omnichannel transcript filename breaking download links

- <details><summary>Updated dependencies [89964144e042c8d9282b51efd89e1e684077fdd7, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/core-typings@7.4.0

  </details>

## 0.2.14-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.5

  </details>

## 0.2.14-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.4

  </details>

## 0.2.13-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.3

  </details>

## 0.2.13-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.2

  </details>

## 0.2.13-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.1

  </details>

## 0.2.13-rc.0

### Patch Changes

- ([#35215](https://github.com/RocketChat/Rocket.Chat/pull/35215)) Fixes omnichannel transcript filename breaking download links

- <details><summary>Updated dependencies [89964144e042c8d9282b51efd89e1e684077fdd7, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.0

  </details>

## 0.2.13

### Patch Changes

- ([#35353](https://github.com/RocketChat/Rocket.Chat/pull/35353) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes omnichannel transcript filename breaking download links

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.3

  </details>

## 0.2.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.2

  </details>

## 0.2.11

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.1

  </details>

## 0.2.10

### Patch Changes

- <details><summary>Updated dependencies [8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944]:</summary>
  - @rocket.chat/core-typings@7.3.0

  </details>

## 0.2.10-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.5

  </details>

## 0.2.10-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.4

  </details>

## 0.2.10-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.3

  </details>

## 0.2.10-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.2

  </details>

## 0.2.10-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.1

  </details>

## 0.2.10-rc.0

### Patch Changes

- <details><summary>Updated dependencies [8942b0032af976738a7c602fa389803dda30c0dc, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944]:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.0

  </details>

## 0.2.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.1

  </details>

## 0.2.8

### Patch Changes

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/core-typings@7.2.0

  </details>

## 0.2.8-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.3

  </details>

## 0.2.8-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.2

  </details>

## 0.2.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.1

  </details>

## 0.2.8-rc.0

### Patch Changes

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.0

  </details>

## 0.2.7

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0

  </details>

## 0.2.7-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.3

  </details>

## 0.2.7-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.2

  </details>

## 0.2.7-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.1

  </details>

## 0.2.7-rc.0

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.0

  </details>

## 0.2.6

### Patch Changes

- <details><summary>Updated dependencies [bcacbb1cee, b338807d76, 3ea02d3cc1, e3629e065b, 03d148524b, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/core-typings@7.0.0

  </details>

## 0.2.6-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.6

  </details>

## 0.2.6-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.5

  </details>

## 0.2.6-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.4

  </details>

## 0.2.6-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.3

  </details>

## 0.2.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.2

  </details>

## 0.2.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.1

  </details>

## 0.2.6-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7726d68374, bcacbb1cee, b338807d76, 3ea02d3cc1, e3629e065b, 03d148524b, 81998f3450, 509143d6dd]:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.0

  </details>

## 0.2.5

### Patch Changes

- <details><summary>Updated dependencies [274f4f5881, 927710d778, 12d6307998]:</summary>
  - @rocket.chat/core-typings@6.13.0

  </details>

## 0.2.5-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.6

  </details>

## 0.2.5-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.5

  </details>

## 0.2.5-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.4

  </details>

## 0.2.5-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.3

  </details>

## 0.2.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.2

  </details>

## 0.2.5-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.1

  </details>

## 0.2.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [274f4f5881, 927710d778, 12d6307998]:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.0

  </details>

## 0.2.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.1

  </details>

## 0.2.3

### Patch Changes

- <details><summary>Updated dependencies [7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/core-typings@6.12.0

  </details>

## 0.2.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.6

  </details>

## 0.2.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.5

  </details>

## 0.2.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.4

  </details>

## 0.2.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>

## 0.2.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.3

  </details>

## 0.2.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.2

  </details>

## 0.2.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.1

  </details>

## 0.2.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.0

  </details>

## 0.2.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.2
  </details>

## 0.2.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.1

  </details>

## 0.2.0

### Minor Changes

- ([#32752](https://github.com/RocketChat/Rocket.Chat/pull/32752)) Added system messages support for Omnichannel PDF transcripts and email transcripts. Currently these transcripts don't render system messages and is shown as an empty message in PDF/email. This PR adds this support for all valid livechat system messages.

  Also added a new setting under transcripts, to toggle the inclusion of system messages in email and PDF transcripts.

### Patch Changes

- <details><summary>Updated dependencies [2d89a0c448, 24f7df4894, b8e5887fb9]:</summary>
  - @rocket.chat/core-typings@6.11.0

  </details>

## 0.2.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.6

  </details>

## 0.2.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.5

  </details>

## 0.2.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.4

  </details>

## 0.2.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.3

  </details>

## 0.2.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.2

  </details>

## 0.2.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.1

  </details>

## 0.2.0-rc.0

### Minor Changes

- ([#32752](https://github.com/RocketChat/Rocket.Chat/pull/32752)) Added system messages support for Omnichannel PDF transcripts and email transcripts. Currently these transcripts don't render system messages and is shown as an empty message in PDF/email. This PR adds this support for all valid livechat system messages.

  Also added a new setting under transcripts, to toggle the inclusion of system messages in email and PDF transcripts.

### Patch Changes

- <details><summary>Updated dependencies [2d89a0c448, 24f7df4894, b8e5887fb9]:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.0

  </details>
  </details>

## 0.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.1

  </details>

## 0.1.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [1240c874a5, 5f95c4ec6b, f75a2cb4bb, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0

  </details>

## 0.1.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.7

  </details>

## 0.1.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.6

  </details>

## 0.1.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.5

  </details>

## 0.1.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.4

  </details>

## 0.1.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.3

  </details>

## 0.1.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.2

  </details>

## 0.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.1

  </details>

## 0.1.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [1240c874a5, 5f95c4ec6b, f75a2cb4bb, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.0

## 0.0.42

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.3

  </details>

## 0.0.41

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.2

  </details>

## 0.0.40

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.1

  </details>

## 0.0.39

### Patch Changes

- ([#32311](https://github.com/RocketChat/Rocket.Chat/pull/32311)) Fixed multiple issues with PDF generation logic when a quoted message was too big to fit in one single page. This was causing an internal infinite loop within the library (as it tried to make it fit, failing and then trying to fit on next page where the same happened thus causing a loop).
  The library was not able to break down some nested views and thus was trying to fit the whole quote on one single page. Logic was updated to allow wrapping of the contents when messages are quoted (so they can span multiple lines) and removed a bunch of unnecesary views from the code.
- <details><summary>Updated dependencies [ff4e396416, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0

  </details>

## 0.0.39-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.2

  </details>

## 0.0.39-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.1

  </details>

## 0.0.39-rc.0

### Patch Changes

- ([#32311](https://github.com/RocketChat/Rocket.Chat/pull/32311)) Fixed multiple issues with PDF generation logic when a quoted message was too big to fit in one single page. This was causing an internal infinite loop within the library (as it tried to make it fit, failing and then trying to fit on next page where the same happened thus causing a loop).
  The library was not able to break down some nested views and thus was trying to fit the whole quote on one single page. Logic was updated to allow wrapping of the contents when messages are quoted (so they can span multiple lines) and removed a bunch of unnecesary views from the code.
- <details><summary>Updated dependencies [ff4e396416, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.0

  </details>

## 0.0.38

### Patch Changes

- <details><summary>Updated dependencies [c47a8e3514, b94ca7c30b, 4aba7c8a26]:</summary>
  - @rocket.chat/core-typings@6.8.0

  </details>

## 0.0.38-rc.2

### Patch Changes

- <details><summary>Updated dependencies [b94ca7c30b]:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.2

  </details>

## 0.0.38-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.1

  </details>

## 0.0.38-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c47a8e3514, 4aba7c8a26]:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.0

## 0.0.37

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.2

  </details>

## 0.0.36

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.1

  </details>

## 0.0.35

### Patch Changes

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, b9e897a8f5]:</summary>
  - @rocket.chat/core-typings@6.7.0

  </details>

## 0.0.35-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.4

  </details>

## 0.0.35-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.3

  </details>

## 0.0.35-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.2

  </details>

## 0.0.35-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.1

  </details>

## 0.0.35-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, b9e897a8f5]:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.0

  </details>

## 0.0.34

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.6

  </details>

## 0.0.33

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.5

  </details>

## 0.0.32

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.4

  </details>

## 0.0.31

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.3

  </details>

## 0.0.30

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.2

  </details>

## 0.0.29

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.1

  </details>

## 0.0.28

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- ([#31349](https://github.com/RocketChat/Rocket.Chat/pull/31349) by [@Subhojit-Dey1234](https://github.com/Subhojit-Dey1234)) feat: Implemented InlineCode handling in Bold, Italic and Strike

- <details><summary>Updated dependencies [b223cbde14, dbb08ef948, fdd9852079, b4b2cd20a8]:</summary>
  - @rocket.chat/core-typings@6.6.0

  </details>

## 0.0.28-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.7

  </details>

## 0.0.28-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.6

  </details>

## 0.0.28-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.5

  </details>

## 0.0.28-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.4

## 0.0.28-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.3

## 0.0.28-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.2

## 0.0.28-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.1

## 0.0.28-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- dbb08ef948: feat: Implemented InlineCode handling in Bold, Italic and Strike
- Updated dependencies [b223cbde14]
- Updated dependencies [dbb08ef948]
- Updated dependencies [fdd9852079]
- Updated dependencies [b4b2cd20a8]
  - @rocket.chat/core-typings@6.6.0-rc.0

## 0.0.27

### Patch Changes

- @rocket.chat/core-typings@6.5.3

## 0.0.26

### Patch Changes

- @rocket.chat/core-typings@6.5.2

## 0.0.25

### Patch Changes

- Updated dependencies [c2b224fd82]
  - @rocket.chat/core-typings@6.5.1

## 0.0.24

### Patch Changes

- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/core-typings@6.5.0

## 0.0.24-rc.12

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.19

## 0.0.24-rc.11

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.18

## 0.0.24-rc.10

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.17

## 0.0.24-rc.9

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.16

## 0.0.24-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.15

## 0.0.24-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.14

## 0.0.24-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.13

## 0.0.24-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.12

## 0.0.24-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.11

## 0.0.24-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.10

## 0.0.24-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.9

## 0.0.24-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.8

## 0.0.21-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.7

## 0.0.21-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.6

## 0.0.21-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.5

## 0.0.21-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.4

## 0.0.21-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.3

## 0.0.21-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.2

## 0.0.21-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.1

## 0.0.21-rc.0

### Patch Changes

- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/core-typings@6.5.0-rc.0

## 0.0.23

### Patch Changes

- @rocket.chat/core-typings@6.4.8

## 0.0.22

### Patch Changes

- @rocket.chat/core-typings@6.4.7

## 0.0.21

### Patch Changes

- @rocket.chat/core-typings@6.4.6

## 0.0.20

### Patch Changes

- @rocket.chat/core-typings@6.4.5

## 0.0.19

### Patch Changes

- @rocket.chat/core-typings@6.4.4

## 0.0.18

### Patch Changes

- @rocket.chat/core-typings@6.4.3

## 0.0.17

### Patch Changes

- @rocket.chat/core-typings@6.4.2

## 0.0.16

### Patch Changes

- @rocket.chat/core-typings@6.4.1

## 0.0.15

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [1041d4d361]
- Updated dependencies [61128364d6]
- Updated dependencies [d45365436e]
  - @rocket.chat/core-typings@6.4.0

## 0.0.15-rc.5

### Patch Changes

- Updated dependencies [1041d4d361]
  - @rocket.chat/core-typings@6.4.0-rc.5

## 0.0.14-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.4

## 0.0.14-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.3

## 0.0.14-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.2

## 0.0.14-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.1

## 0.0.14-rc.0

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [61128364d6]
- Updated dependencies [d45365436e]
  - @rocket.chat/core-typings@6.4.0-rc.0

## 0.0.13

### Patch Changes

- @rocket.chat/core-typings@6.3.7

## 0.0.12

### Patch Changes

- @rocket.chat/core-typings@6.3.6

## 0.0.11

### Patch Changes

- @rocket.chat/core-typings@6.3.5

## 0.0.10

### Patch Changes

- @rocket.chat/core-typings@6.3.4

## 0.0.9

### Patch Changes

- @rocket.chat/core-typings@6.3.3

## 0.0.8

### Patch Changes

- @rocket.chat/core-typings@6.3.2

## 0.0.7

### Patch Changes

- @rocket.chat/core-typings@6.3.1

## 0.0.6

### Patch Changes

- Updated dependencies [e14ec50816]
- Updated dependencies [9da856cc67]
- Updated dependencies [12d97e16c2]
- Updated dependencies [48ac55f4ea]
  - @rocket.chat/core-typings@6.3.0

## 0.0.6-rc.10

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.10

## 0.0.6-rc.9

### Patch Changes

- Updated dependencies [48ac55f4ea]
  - @rocket.chat/core-typings@6.3.0-rc.9

## 0.0.6-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.8

## 0.0.6-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.7

## 0.0.6-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.6

## 0.0.6-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.5

## 0.0.6-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.4

## 0.0.6-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.3

## 0.0.6-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.2

## 0.0.6-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.1

## 0.0.5

### Patch Changes

- @rocket.chat/core-typings@6.2.10

## 0.0.4

## 0.0.3-rc.0

### Patch Changes

- Updated dependencies [e14ec50816]
- Updated dependencies [9da856cc67]
- Updated dependencies [12d97e16c2]
  - @rocket.chat/core-typings@6.3.0-rc.0

## 0.0.2

### Patch Changes

- Updated dependencies []:
  - @rocket.chat/core-typings@6.2.6
