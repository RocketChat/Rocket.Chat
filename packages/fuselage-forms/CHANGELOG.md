# @rocket.chat/fuselage-forms

## 4.0.0-rc.0

### Minor Changes

- ([#43698](https://github.com/RocketChat/Rocket.Chat/pull/43698)) Ships only an ES module build. The `dist/cjs` and `dist/esm` builds are replaced by a single one in `dist`, and the package now declares an `exports` map, so deep imports into `dist` no longer resolve. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later).

### Patch Changes

- ([#43839](https://github.com/RocketChat/Rocket.Chat/pull/43839)) Declares React 19 as the required peer version of the Fuselage packages:

  - `@rocket.chat/fuselage` calls `use()` and reads `ref` as a regular prop instead of through `forwardRef`, so it doesn't work with React 18.
  - `@rocket.chat/fuselage-forms` reads `ref` as a regular prop and builds on `@rocket.chat/fuselage`.
  - `@rocket.chat/fuselage-toastbar` and `@rocket.chat/fuselage-ui-kit` build on `@rocket.chat/fuselage`.
  - `@rocket.chat/fuselage-hooks` uses no React 19-only API, but takes the same range as the other packages, since it is only tested against React 19.

- <details><summary>Updated dependencies [326d4bd3842f4c2150fb945ef758e22a5994f4c0, 704b6bbb90ede761db95da99cb2fd56a918dc24d, c6ab45e3e01aab5e80c471874b78b4af388a75db, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 5ce096236dc797e68367d426f381c7ed44a64d5d, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 5a67fbef25e46a7102980f8b2eff446144ca7592, 5a67fbef25e46a7102980f8b2eff446144ca7592, 7bd48dbab6b31728011c069f2ff9016ad7443699, 5a67fbef25e46a7102980f8b2eff446144ca7592, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, 2ae248036502e86bba296913951b20db399952cb, 40a6b86ae6ead46c4d358befa6356cab4837574c, 9cbd30d603f6b08f23bfc1e92254c1833bf330f9, e4a10bb6d5c257728ef5068ccf9ec8733eed3dca, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 340ad0f12afa488d58c055994da85966acaf61ad, acee05d3c725be775d3a99bceb9b0ff8ac6e795e, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, 22423b65f814b0e006325f8ffea920c642c913c6, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6999db88a3ecb7005952f97f0dcefaa3ad68f518, a51d859fa065717ba5e20caee0eba10c0632e8ac, 63b538057163ed1af34956959d1f79f75d0a4874, 156b72d9770e97de49cae8427f4cf710f4f63474, 7bd48dbab6b31728011c069f2ff9016ad7443699, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 6501c358db3a075e7f373cab068b2ff9216b619e, 1af665c94c0394ac8e6b7d7c3c93a4f30ebe25e1, 2ae248036502e86bba296913951b20db399952cb, 6501c358db3a075e7f373cab068b2ff9216b619e, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 137683dedb5bbd72bc75cf1fa73f70ef351ba23c, ebf0e8bc27a4b9130f3428a5d1e9211d4afc7073, 76de24ff24d804e56ec89d66d0da3bb648e1833d, 704b6bbb90ede761db95da99cb2fd56a918dc24d, 6501c358db3a075e7f373cab068b2ff9216b619e, a160b43e7603f283d4dc98e4879ecba4e7a6a7ec, fdc395a869f436ab2a60c4cf6500736445617408, 83d27552e98cb956399df4afd3815aa6175c731f, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 65aaceefe4eb1104e2e72927df187d294b594d2a, a5a71884a76c79984bcfd91f90ca09c7428b844c, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, a5bedf40a77ef9cd0afd7d0672ff7a46bdd6ed54, 780264b9259638c85988ad820dde4d0901f67521, a7265e759488a42290c2b8face50d40e599b8651, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, faa84602d0e568cf50ac28fa49942d37552099eb, f991bbe4e0ad1b10a444762115ab83c3a404eac6, ee40f086971ba0cb5e59dc6a824cc6d000657198, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 326d4bd3842f4c2150fb945ef758e22a5994f4c0]:</summary>
  - @rocket.chat/fuselage@3.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.45.0-rc.0

  </details>

## 3.0.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, 9971f492da4960edce747fa9feb07c7fc332dbac, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, 34234f0163d4052dc611034b4dd5d18971a973d8, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/fuselage-hooks@0.44.1

  </details>

## 3.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, 9971f492da4960edce747fa9feb07c7fc332dbac, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, 34234f0163d4052dc611034b4dd5d18971a973d8, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0-rc.0
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.1-rc.0

  </details>

## 2.0.0

### Patch Changes

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed wrapped inputs (`CheckBox`, `RadioButton`, `ToggleSwitch`) staying subscribed to their field's label clicks after being unmounted or replaced. Clicking the label no longer focuses and clicks detached inputs.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed inputs getting an `id` made of two space-separated ids when their field registers a `placeholder` descriptor. The `id` now always matches the label's `htmlFor`, and the placeholder only joins `aria-labelledby`.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed `HiddenLabel`, `LabelFor` and `ReferencedLabel` ignoring the `ref` passed by the caller. The ref now receives the rendered label element.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed `CheckBox`, `RadioButton` and `ToggleSwitch` keeping their first label as their accessible name when the `FieldLabel` text changed later.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Moved `@rocket.chat/fuselage-forms` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 1.5.1 release. The exported components keep the same API.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed inputs rendered outside a `Field` discarding the accessibility props they were given. Their `id` and `aria-labelledby` pointed to a label that doesn't exist, which left them without an accessible name; `aria-describedby` was emptied; and `aria-invalid` was always `false`, hiding errors the caller had flagged. Outside a `Field`, the inputs now keep the props they were given.

- <details><summary>Updated dependencies [80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, dd082311778ac467d36a72589bc675f1ab2b2cbe, 5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 2d3331be63dde3449245963c33444dcb15fa8869, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535]:</summary>
  - @rocket.chat/fuselage@1.0.0
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/fuselage-hooks@0.44.0

  </details>

## 2.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies [5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4]:</summary>
  - @rocket.chat/fuselage@1.0.0-rc.1

  </details>

## 2.0.0-rc.0

### Patch Changes

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed wrapped inputs (`CheckBox`, `RadioButton`, `ToggleSwitch`) staying subscribed to their field's label clicks after being unmounted or replaced. Clicking the label no longer focuses and clicks detached inputs.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed inputs getting an `id` made of two space-separated ids when their field registers a `placeholder` descriptor. The `id` now always matches the label's `htmlFor`, and the placeholder only joins `aria-labelledby`.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed `HiddenLabel`, `LabelFor` and `ReferencedLabel` ignoring the `ref` passed by the caller. The ref now receives the rendered label element.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed `CheckBox`, `RadioButton` and `ToggleSwitch` keeping their first label as their accessible name when the `FieldLabel` text changed later.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Moved `@rocket.chat/fuselage-forms` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 1.5.1 release. The exported components keep the same API.

- ([#42650](https://github.com/RocketChat/Rocket.Chat/pull/42650)) Fixed inputs rendered outside a `Field` discarding the accessibility props they were given. Their `id` and `aria-labelledby` pointed to a label that doesn't exist, which left them without an accessible name; `aria-describedby` was emptied; and `aria-invalid` was always `false`, hiding errors the caller had flagged. Outside a `Field`, the inputs now keep the props they were given.

- <details><summary>Updated dependencies [80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, dd082311778ac467d36a72589bc675f1ab2b2cbe, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 2d3331be63dde3449245963c33444dcb15fa8869, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535]:</summary>
  - @rocket.chat/fuselage@1.0.0-rc.0
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/fuselage-hooks@0.44.0-rc.0

  </details>

## 1.5.1

### Patch Changes

- [#2135](https://github.com/RocketChat/fuselage/pull/2135) [`70fd444`](https://github.com/RocketChat/fuselage/commit/70fd444a925a072c8229de79bb9b68e099b64a28) Thanks [@tassoevan](https://github.com/tassoevan)! - chore(fuselage-forms): Deprecate `AutoComplete` in favor of `MultiSelectFiltered`

## 1.5.0

### Minor Changes

- [#2060](https://github.com/RocketChat/fuselage/pull/2060) [`ee381bb`](https://github.com/RocketChat/fuselage/commit/ee381bb32982d0f4ed9ef26385b5016e0a2e4023) Thanks [@tassoevan](https://github.com/tassoevan)! - feat: Remove deprecations and keep documentation comments

### Patch Changes

- [#2069](https://github.com/RocketChat/fuselage/pull/2069) [`4e9188c`](https://github.com/RocketChat/fuselage/commit/4e9188c294806d38bd5755e37238ac9c0e470aee) Thanks [@tassoevan](https://github.com/tassoevan)! - fix: Pass filtered select anchor props via context

- Updated dependencies [[`ee381bb`](https://github.com/RocketChat/fuselage/commit/ee381bb32982d0f4ed9ef26385b5016e0a2e4023), [`46e9cc3`](https://github.com/RocketChat/fuselage/commit/46e9cc36b03bcdd8668f6146dd6e326857416a39)]:
  - @rocket.chat/emitter@0.33.0

## 1.4.0

### Minor Changes

- [#1999](https://github.com/RocketChat/fuselage/pull/1999) [`6e37f9d`](https://github.com/RocketChat/fuselage/commit/6e37f9d2fee4c9ebeb8ea2c1601bbd4c89905859) Thanks [@tassoevan](https://github.com/tassoevan)! - feat!: Upgrade to React 19

## 1.3.0

### Minor Changes

- [#1956](https://github.com/RocketChat/fuselage/pull/1956) [`3a7c41d`](https://github.com/RocketChat/fuselage/commit/3a7c41d4d23b88a7867bd260f2fe5832085716f5) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(fuselage-forms): add `AutoComplete` component

## 1.2.0

### Minor Changes

- [#1942](https://github.com/RocketChat/fuselage/pull/1942) [`ef9dedd`](https://github.com/RocketChat/fuselage/commit/ef9dedd02084073731bd9cc008e1268e23b4b9a0) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(fuselage-forms): Add `MultiSelectFiltered` component

## 1.1.1

### Patch Changes

- [#1922](https://github.com/RocketChat/fuselage/pull/1922) [`5e50887`](https://github.com/RocketChat/fuselage/commit/5e5088707fd0c1bdfcfd320797422069e87d36cb) Thanks [@dougfabris](https://github.com/dougfabris)! - fix(fuselage-forms): withLabelHelpers missing forwardRef

- [#1921](https://github.com/RocketChat/fuselage/pull/1921) [`e0ac8d5`](https://github.com/RocketChat/fuselage/commit/e0ac8d59512ae46ff7d089824a777cdab760c92f) Thanks [@juliajforesti](https://github.com/juliajforesti)! - fix(fuselage-forms): missing `role alert` on `FieldError`

## 1.1.0

### Minor Changes

- [#1900](https://github.com/RocketChat/fuselage/pull/1900) [`1b23670`](https://github.com/RocketChat/fuselage/commit/1b23670e2f0d7aa454d9b2d0d18f59994281e858) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(fuselage-forms): add `Slider` component

- [#1901](https://github.com/RocketChat/fuselage/pull/1901) [`e5c02b9`](https://github.com/RocketChat/fuselage/commit/e5c02b9a29aa5ccad16fd62d4748042145368519) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(fuselage-forms): add `MultiSelect` component
  feat(fuselage): improve `MultiSelect` a11y

## 1.0.0

### Patch Changes

- [#1849](https://github.com/RocketChat/fuselage/pull/1849) [`99b319c`](https://github.com/RocketChat/fuselage/commit/99b319c6c2ef1015d1d1edb027068c23dc1e29d9) Thanks [@tassoevan](https://github.com/tassoevan)! - feat(storybook-dark-mode): Fork `storybook-dark-mode`

- Updated dependencies [[`1179d3f`](https://github.com/RocketChat/fuselage/commit/1179d3f3fb954f00741fd99ddd979b00f39c937e)]:
  - @rocket.chat/fuselage-hooks@0.39.0
  - @rocket.chat/emitter@0.32.0

## 0.1.1

### Patch Changes

- [#1740](https://github.com/RocketChat/fuselage/pull/1740) [`fd4847a`](https://github.com/RocketChat/fuselage/commit/fd4847a9a62b33a4c73d5b234c515ec92d9b6c27) Thanks [@gabriellsh](https://github.com/gabriellsh)! - fix(fuselage-forms): Clicking on label does not focus on input

- [#1762](https://github.com/RocketChat/fuselage/pull/1762) [`cce8e7f`](https://github.com/RocketChat/fuselage/commit/cce8e7f7ae5bb261e95936c586ac831366579b7d) Thanks [@tassoevan](https://github.com/tassoevan)! - Deletes the `@rocket.chat/fuselage-polyfills` package

- Updated dependencies [[`fd4847a`](https://github.com/RocketChat/fuselage/commit/fd4847a9a62b33a4c73d5b234c515ec92d9b6c27), [`a1bcbe8`](https://github.com/RocketChat/fuselage/commit/a1bcbe87cec75e4ad3561571e837e3bb0da28886)]:
  - @rocket.chat/fuselage-hooks@0.38.1

## 0.1.0

### Minor Changes

- [#1670](https://github.com/RocketChat/fuselage/pull/1670) [`bbc28d1`](https://github.com/RocketChat/fuselage/commit/bbc28d1fe1fea3f36acd7bcf8467ca01c7ccdcd4) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(fuselage-forms): Create Package - Form utility wrappers for a11y compliance
