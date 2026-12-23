# @rocket.chat/ui-video-conf

## 38.0.0-rc.0

### Patch Changes

- ([#43653](https://github.com/RocketChat/Rocket.Chat/pull/43653)) Renders `CheckBox`, `RadioButton`, `ToggleSwitch`, `Chip`, `Badge`, `ButtonGroup`, `Button`, `IconButton`, `SplitButton` and `Tag` with Tamagui frames compiled to static CSS. Their look is unchanged at the default font size and in the light and high-contrast themes; the differences are listed below. Each one now declares a platform-neutral contract (`<Component>.contract.ts`) and takes it plus a typed set of web attributes.

  The Fuselage stylesheet declares the Tamagui token variables (`--t-space-*`, `--t-size-*`, `--t-radius-*`, `--t-zIndex-*`), so the frames resolve their tokens where Fuselage runs on the Tamagui runtime and not only in a zero-runtime build.

  The published build registers the Tamagui configuration itself when it is loaded, so the components render without the consumer configuring Tamagui. Zero-runtime builds compile the sources and do not include the registration.

  ### Breaking for npm consumers
  - `style` is no longer accepted by these components and no longer reaches their elements. Their props narrow to the attributes they declare: an attribute outside that list no longer type-checks, and one passed anyway is not forwarded. This includes the native `input` of `CheckBox`, `RadioButton` and `ToggleSwitch`, which takes the attributes and handlers forms and field labels hand an input (`name`, `value`, `checked`, `defaultChecked`, `disabled`, `readOnly`, `required`, `autoFocus`, `tabIndex`, `inert`, `title`, `onChange`, `onBlur`, `onFocus`, `onClick`, `onKeyDown`), `id`, `aria-*` and `data-*`.
  - `Button`, `IconButton`, `Chip` and `Tag`: `onPress` is the press handler. `onClick` still works on the web as a deprecated alias and still receives the event.
  - `Button` and `IconButton` take, besides their variations: `id`, `className`, `title`, `role`, `tabIndex`, `aria-*`, `data-*`, `is` (`'button'` or `'a'`), `external`, `type`, `form`, `name`, `value`, `autoFocus`, `href`, `target`, `rel`, `download`, and the pointer, keyboard, focus and touch handlers a menu or tooltip trigger hands a button. `Button` also takes `onDragOver` and `onDrop`. Other DOM attributes, `label` among them, are no longer forwarded.
  - `Button` and `IconButton` are no longer Boxes: `Margins` does not give them a margin, and they take no Box styling.
  - `IconButton` renders its glyph inside a `span` (`button > span > i`). A link (`is='a'`) has no disabled look and no longer receives a `disabled` attribute.
  - A class that overrides a property the component sets needs a higher specificity than one class, such as `&[class]`: the compiled rules come last in the page.
  - `Chip` no longer goes through `withBoxStyling`, so Box styling props stop reaching it.
  - `Badge`: the `is` prop is removed; it always renders a `span`, and it takes no DOM handlers.
  - `ButtonGroup`: besides its variations it takes `id`, `title`, `role`, `aria-label`, `aria-labelledby`, `aria-orientation`, `data-*`, `onClick` and the capture handlers a toolbar uses (`onKeyDownCapture`, `onFocusCapture`, `onBlurCapture`).
  - `SplitButton` no longer restyles its children with selectors: the `Button`, `IconButton` and `SplitButtonTrigger` inside it read their place and the tone of the group from it.
  - `Tag` is no longer a Box: Box styling props stop reaching it and `Margins` does not give it a margin. It renders a `span`, or an `a` when it has an `href`, and takes the variations it declares plus `id`, `className`, `title`, `role`, `tabIndex`, `aria-*`, `data-*`, `href`, `target`, `rel` and `onPress`. Other DOM attributes and handlers are no longer forwarded. `Tag` drives `MessageRole`, `HeaderTag` and `SidePanelTag`, so they narrow the same way.
  - A `testID` prop is accepted by all ten and is written as `data-testid`.
  - The theme hooks that reached these components are gone, with no replacement: every `--rcx-button-*` hook (the colors of each kind and state, `--rcx-button-border-width`, `--rcx-button-border-radius`, `--rcx-button-ghost-*`), `--rcx-split-button-*-color`, `--rcx-input-colors-focus-shadow-color`, `--rcx-check-box-border-radius`, `--rcx-toggle-switch-border-radius`, `--rcx-chip-*`, `--rcx-badge-colors-*`, `--rcx-badge-border-radius`, `--rcx-tag-colors-*` and `--rcx-tag-border-radius`; `--rcx-link-*` no longer reaches `Tag`. Custom CSS that sets them no longer changes these components; the palette variables (`--rcx-color-*`) still do. The background of the `SplitButton` group still reads `--rcx-split-button-*background-color`.

  ### Visible changes
  - With a root font size other than 16px, the label of a `Button` sits a few pixels higher (its block padding no longer follows the font size) and the track of a `ToggleSwitch` is half a pixel shorter.
  - Text a `Chip` renders outside its label, through `renderThumb` or `renderDismissSymbol`, no longer inherits the chip's type scale.

  ### React Native

  Nothing here is visible on the web: the web build renders the same elements, and `PressTarget` renders only its children there. The additions apply where the `react-native` export condition resolves and are not exported from the package index:

  - `Box` and `Text` render through a host resolved per platform (`View`, `Text`, `TextInput`, `Image` on native); a `Box` with a press handler renders a `Pressable`.
  - A native input maps `onChangeText` to the neutral `onChange`.
  - `PressTarget` makes a frame pressable on native with a `Pressable` that carries the press handlers and the `role` and `aria-*` states; `Button`, `IconButton`, `Chip` and `Tag` take their press through it.
  - `ToggleSwitch` has a native twin that draws its track and thumb as views.

- <details><summary>Updated dependencies [326d4bd3842f4c2150fb945ef758e22a5994f4c0, 704b6bbb90ede761db95da99cb2fd56a918dc24d, c6ab45e3e01aab5e80c471874b78b4af388a75db, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 5ce096236dc797e68367d426f381c7ed44a64d5d, 3e4ae5c19f4e1013185d9da408d012f1cb865d0b, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 5a67fbef25e46a7102980f8b2eff446144ca7592, 5a67fbef25e46a7102980f8b2eff446144ca7592, 7bd48dbab6b31728011c069f2ff9016ad7443699, 5a67fbef25e46a7102980f8b2eff446144ca7592, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, 2ae248036502e86bba296913951b20db399952cb, 40a6b86ae6ead46c4d358befa6356cab4837574c, 9cbd30d603f6b08f23bfc1e92254c1833bf330f9, e4a10bb6d5c257728ef5068ccf9ec8733eed3dca, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 340ad0f12afa488d58c055994da85966acaf61ad, acee05d3c725be775d3a99bceb9b0ff8ac6e795e, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, 22423b65f814b0e006325f8ffea920c642c913c6, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6999db88a3ecb7005952f97f0dcefaa3ad68f518, a51d859fa065717ba5e20caee0eba10c0632e8ac, 63b538057163ed1af34956959d1f79f75d0a4874, 156b72d9770e97de49cae8427f4cf710f4f63474, 7bd48dbab6b31728011c069f2ff9016ad7443699, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 6501c358db3a075e7f373cab068b2ff9216b619e, 1af665c94c0394ac8e6b7d7c3c93a4f30ebe25e1, 2ae248036502e86bba296913951b20db399952cb, 6501c358db3a075e7f373cab068b2ff9216b619e, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 137683dedb5bbd72bc75cf1fa73f70ef351ba23c, ebf0e8bc27a4b9130f3428a5d1e9211d4afc7073, 76de24ff24d804e56ec89d66d0da3bb648e1833d, 704b6bbb90ede761db95da99cb2fd56a918dc24d, 6501c358db3a075e7f373cab068b2ff9216b619e, a160b43e7603f283d4dc98e4879ecba4e7a6a7ec, fdc395a869f436ab2a60c4cf6500736445617408, 83d27552e98cb956399df4afd3815aa6175c731f, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 65aaceefe4eb1104e2e72927df187d294b594d2a, a5a71884a76c79984bcfd91f90ca09c7428b844c, 24f831aa75989d0a3c45ea6391bcf87b6f371f6d, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, a5bedf40a77ef9cd0afd7d0672ff7a46bdd6ed54, 780264b9259638c85988ad820dde4d0901f67521, a7265e759488a42290c2b8face50d40e599b8651, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, faa84602d0e568cf50ac28fa49942d37552099eb, f991bbe4e0ad1b10a444762115ab83c3a404eac6, f8b6c3513b2bb86d6ad75b515b718e91726469f7, ee40f086971ba0cb5e59dc6a824cc6d000657198, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 7d61a56752bf5cef502d036ad1558343bf1cfc08, 326d4bd3842f4c2150fb945ef758e22a5994f4c0]:</summary>
  - @rocket.chat/fuselage@3.0.0-rc.0
  - @rocket.chat/ui-contexts@38.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.45.0-rc.0
  - @rocket.chat/icons@0.54.0-rc.0
  - @rocket.chat/ui-avatar@34.0.0-rc.0

  </details>

## 37.0.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 9971f492da4960edce747fa9feb07c7fc332dbac, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0
  - @rocket.chat/icons@0.53.0
  - @rocket.chat/css-in-js@0.34.0
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/ui-contexts@37.0.0
  - @rocket.chat/styled@0.35.0
  - @rocket.chat/ui-avatar@33.0.0
  - @rocket.chat/fuselage-hooks@0.44.1

  </details>

## 37.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 9971f492da4960edce747fa9feb07c7fc332dbac, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0-rc.0
  - @rocket.chat/icons@0.53.0-rc.0
  - @rocket.chat/css-in-js@0.34.0-rc.0
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/ui-contexts@37.0.0-rc.0
  - @rocket.chat/styled@0.35.0-rc.0
  - @rocket.chat/ui-avatar@33.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.1-rc.0

  </details>

## 36.0.0

### Patch Changes

- <details><summary>Updated dependencies [80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, dd082311778ac467d36a72589bc675f1ab2b2cbe, 5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 2d3331be63dde3449245963c33444dcb15fa8869, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a838cc5af0652f59d0ab30aa1a488abded0622b1, daa677895dad92d6aab1e84a09f190efd2755ef9, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, cd88334c72f7f2310706abc4d481a2712019e373, 982270a515cc061aafccb82a0605a36ce929d56c]:</summary>
  - @rocket.chat/fuselage@1.0.0
  - @rocket.chat/ui-contexts@36.0.0
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/ui-avatar@32.0.0
  - @rocket.chat/fuselage-hooks@0.44.0
  - @rocket.chat/icons@0.52.0
  - @rocket.chat/styled@0.34.2
  - @rocket.chat/css-in-js@0.33.3

  </details>

## 36.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies [5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4]:</summary>
  - @rocket.chat/ui-avatar@32.0.0-rc.1
  - @rocket.chat/fuselage@1.0.0-rc.1

  </details>

## 36.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, dd082311778ac467d36a72589bc675f1ab2b2cbe, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 2d3331be63dde3449245963c33444dcb15fa8869, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a838cc5af0652f59d0ab30aa1a488abded0622b1, daa677895dad92d6aab1e84a09f190efd2755ef9, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, cd88334c72f7f2310706abc4d481a2712019e373, 982270a515cc061aafccb82a0605a36ce929d56c]:</summary>
  - @rocket.chat/fuselage@1.0.0-rc.0
  - @rocket.chat/ui-contexts@36.0.0-rc.0
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/fuselage-hooks@0.44.0-rc.0
  - @rocket.chat/icons@0.52.0-rc.0
  - @rocket.chat/styled@0.34.2-rc.0
  - @rocket.chat/ui-avatar@32.0.0-rc.0
  - @rocket.chat/css-in-js@0.33.3-rc.0

  </details>

## 35.0.0

### Patch Changes

- <details><summary>Updated dependencies [639dcb1a2d2116eeb956c7dfc7890b48cbdf9782]:</summary>
  - @rocket.chat/css-in-js@0.33.2
  - @rocket.chat/ui-avatar@31.0.0
  - @rocket.chat/ui-contexts@35.0.0

  </details>

## 35.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [639dcb1a2d2116eeb956c7dfc7890b48cbdf9782]:</summary>
  - @rocket.chat/css-in-js@0.33.2-rc.0
  - @rocket.chat/ui-contexts@35.0.0-rc.0
  - @rocket.chat/ui-avatar@31.0.0-rc.0

  </details>

## 34.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@30.0.0
  - @rocket.chat/ui-contexts@34.0.0

  </details>

## 34.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@34.0.0-rc.0
  - @rocket.chat/emitter@0.33.0
  - @rocket.chat/ui-avatar@30.0.0-rc.0

  </details>

## 33.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@29.0.0
  - @rocket.chat/ui-contexts@33.0.0

  </details>

## 33.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@33.0.0-rc.0
  - @rocket.chat/ui-avatar@29.0.0-rc.0

  </details>

## 32.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@28.0.0
  - @rocket.chat/ui-contexts@32.0.0

  </details>

## 32.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@32.0.0-rc.0
  - @rocket.chat/ui-avatar@28.0.0-rc.0

  </details>

## 31.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@27.0.0
  - @rocket.chat/ui-contexts@31.0.0

  </details>

## 31.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@31.0.0-rc.0
  - @rocket.chat/ui-avatar@27.0.0-rc.0

  </details>

## 30.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@26.0.0
  - @rocket.chat/ui-contexts@30.0.0

  </details>

## 30.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@26.0.0-rc.2
  - @rocket.chat/ui-contexts@30.0.0-rc.2

  </details>

## 30.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@30.0.0-rc.1
  - @rocket.chat/ui-avatar@26.0.0-rc.1

  </details>

## 29.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@25.0.2
  - @rocket.chat/ui-contexts@29.0.2

  </details>

## 29.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@25.0.1
  - @rocket.chat/ui-contexts@29.0.1

  </details>

## 30.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@26.0.0-rc.0
  - @rocket.chat/ui-contexts@30.0.0-rc.0

  </details>

## 29.0.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [539659af22bc19880eda047dfc0b152472ccb65c, 43d0cfc6a70e8a31d5f3d24162216dae6b07efdd]:</summary>
  - @rocket.chat/ui-contexts@29.0.0
  - @rocket.chat/ui-avatar@25.0.0

  </details>

## 29.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@25.0.0-rc.4
  - @rocket.chat/ui-contexts@29.0.0-rc.4

  </details>

## 29.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@25.0.0-rc.3
  - @rocket.chat/ui-contexts@29.0.0-rc.3

  </details>

## 29.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@25.0.0-rc.2
  - @rocket.chat/ui-contexts@29.0.0-rc.2

  </details>

## 29.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@25.0.0-rc.1
  - @rocket.chat/ui-contexts@29.0.0-rc.1

  </details>

## 29.0.0-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [539659af22bc19880eda047dfc0b152472ccb65c, 43d0cfc6a70e8a31d5f3d24162216dae6b07efdd]:</summary>
  - @rocket.chat/ui-contexts@29.0.0-rc.0
  - @rocket.chat/ui-avatar@25.0.0-rc.0

  </details>

## 28.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@24.0.1
  - @rocket.chat/ui-contexts@28.0.1

  </details>

## 28.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@24.0.0
  - @rocket.chat/ui-contexts@28.0.0

  </details>

## 28.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@24.0.0-rc.2
  - @rocket.chat/ui-contexts@28.0.0-rc.2

  </details>

## 28.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@24.0.0-rc.1
  - @rocket.chat/ui-contexts@28.0.0-rc.1

  </details>

## 28.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@24.0.0-rc.0
  - @rocket.chat/ui-contexts@28.0.0-rc.0

  </details>

## 27.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@23.0.1
  - @rocket.chat/ui-contexts@27.0.1

  </details>

## 27.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@27.0.0
  - @rocket.chat/ui-avatar@23.0.0

  </details>

## 27.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@23.0.0-rc.2
  - @rocket.chat/ui-contexts@27.0.0-rc.2

  </details>

## 27.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@27.0.0-rc.1
  - @rocket.chat/ui-avatar@23.0.0-rc.1
  </details>

## 27.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@27.0.0-rc.0
  - @rocket.chat/ui-avatar@23.0.0-rc.0

  </details>

## 26.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/ui-avatar@22.0.1
  - @rocket.chat/ui-contexts@26.0.1
  </details>

## 26.0.0

### Patch Changes

- <details><summary>Updated dependencies [ac11ea05ffadeca978c794ff38d5199d9acb2c29]:</summary>
  - @rocket.chat/ui-contexts@26.0.0
  - @rocket.chat/ui-avatar@22.0.0

  </details>

## 26.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@22.0.0-rc.5
  - @rocket.chat/ui-contexts@26.0.0-rc.5

  </details>

## 26.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@22.0.0-rc.4
  - @rocket.chat/ui-contexts@26.0.0-rc.4

  </details>

## 26.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@26.0.0-rc.3
  - @rocket.chat/ui-avatar@22.0.0-rc.3

  </details>

## 26.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@22.0.0-rc.2
  - @rocket.chat/ui-contexts@26.0.0-rc.2

  </details>

## 26.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@22.0.0-rc.1
  - @rocket.chat/ui-contexts@26.0.0-rc.1

  </details>

## 26.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [ac11ea05ffadeca978c794ff38d5199d9acb2c29]:</summary>
  - @rocket.chat/ui-contexts@26.0.0-rc.0
  - @rocket.chat/ui-avatar@22.0.0-rc.0

  </details>

## 25.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@21.0.2
  - @rocket.chat/ui-contexts@25.0.2

  </details>

## 25.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@21.0.1
  - @rocket.chat/ui-contexts@25.0.1

  </details>

## 25.0.0

### Patch Changes

- <details><summary>Updated dependencies [31ab78f0d4648b2ba99513ffce737d52ee34fe7f, 99255057f27b9d854a89da815681a03d0776f846]:</summary>
  - @rocket.chat/ui-contexts@25.0.0
  - @rocket.chat/ui-avatar@21.0.0

  </details>

## 25.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@21.0.0-rc.2
  - @rocket.chat/ui-contexts@25.0.0-rc.2

  </details>

## 25.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@21.0.0-rc.1
  - @rocket.chat/ui-contexts@25.0.0-rc.1

  </details>

## 25.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [31ab78f0d4648b2ba99513ffce737d52ee34fe7f, 99255057f27b9d854a89da815681a03d0776f846]:</summary>
  - @rocket.chat/ui-contexts@25.0.0-rc.0
  - @rocket.chat/ui-avatar@21.0.0-rc.0

  </details>

## 24.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@20.0.2
  - @rocket.chat/ui-contexts@24.0.2

  </details>

## 24.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@20.0.1
  - @rocket.chat/ui-contexts@24.0.1

  </details>

## 24.0.0

### Patch Changes

- <details><summary>Updated dependencies [a25e88c06cafdbe3baf7a40e3bffe3aed5a81cf6]:</summary>
  - @rocket.chat/ui-contexts@24.0.0
  - @rocket.chat/ui-avatar@20.0.0

  </details>

## 24.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@20.0.0-rc.4
  - @rocket.chat/ui-contexts@24.0.0-rc.4

  </details>

## 24.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@20.0.0-rc.3
  - @rocket.chat/ui-contexts@24.0.0-rc.3

  </details>

## 24.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@20.0.0-rc.2
  - @rocket.chat/ui-contexts@24.0.0-rc.2

  </details>

## 24.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@20.0.0-rc.1
  - @rocket.chat/ui-contexts@24.0.0-rc.1

  </details>

## 24.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [a25e88c06cafdbe3baf7a40e3bffe3aed5a81cf6]:</summary>
  - @rocket.chat/ui-contexts@24.0.0-rc.0
  - @rocket.chat/ui-avatar@20.0.0-rc.0

  </details>

## 23.0.0

### Patch Changes

- ([#36207](https://github.com/RocketChat/Rocket.Chat/pull/36207)) Introduces the Outbound Message feature to Omnichannel, allowing organizations to initiate proactive communication with contacts through their preferred messaging channel directly from Rocket.Chat

- <details><summary>Updated dependencies [feba290fc403de27efb6bb9a571bec43413e976a, b0a4602a4461200b9872b2b073ec56fa55ecb466, c6ef437d9071dbd8c08152984dc39542b1ae7306]:</summary>
  - @rocket.chat/ui-contexts@23.0.0
  - @rocket.chat/ui-avatar@19.0.0

  </details>

## 23.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@19.0.0-rc.7
  - @rocket.chat/ui-contexts@23.0.0-rc.7

  </details>

## 23.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@19.0.0-rc.6
  - @rocket.chat/ui-contexts@23.0.0-rc.6

  </details>

## 23.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@19.0.0-rc.5
  - @rocket.chat/ui-contexts@23.0.0-rc.5

  </details>

## 23.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@19.0.0-rc.4
  - @rocket.chat/ui-contexts@23.0.0-rc.4

  </details>

## 23.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@19.0.0-rc.3
  - @rocket.chat/ui-contexts@23.0.0-rc.3

  </details>

## 23.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@19.0.0-rc.2
  - @rocket.chat/ui-contexts@23.0.0-rc.2
  </details>

## 23.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@19.0.0-rc.1
  - @rocket.chat/ui-contexts@23.0.0-rc.1

  </details>

## 23.0.0-rc.0

### Patch Changes

- ([#36207](https://github.com/RocketChat/Rocket.Chat/pull/36207)) Introduces the Outbound Message feature to Omnichannel, allowing organizations to initiate proactive communication with contacts through their preferred messaging channel directly from Rocket.Chat

- <details><summary>Updated dependencies [feba290fc403de27efb6bb9a571bec43413e976a, b0a4602a4461200b9872b2b073ec56fa55ecb466, c6ef437d9071dbd8c08152984dc39542b1ae7306]:</summary>
  - @rocket.chat/ui-contexts@23.0.0-rc.0
  - @rocket.chat/ui-avatar@19.0.0-rc.0

  </details>

## 22.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@18.0.2
  - @rocket.chat/ui-contexts@22.0.2

  </details>

## 22.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/ui-avatar@18.0.1
    - @rocket.chat/ui-contexts@22.0.1
  </details>

## 22.0.0

### Patch Changes

- <details><summary>Updated dependencies [c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/ui-contexts@22.0.0
  - @rocket.chat/ui-avatar@18.0.0

  </details>

## 22.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@18.0.0-rc.6
  - @rocket.chat/ui-contexts@22.0.0-rc.6

  </details>

## 22.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@18.0.0-rc.5
  - @rocket.chat/ui-contexts@22.0.0-rc.5
  </details>

## 22.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@18.0.0-rc.4
  - @rocket.chat/ui-contexts@22.0.0-rc.4
  </details>

## 22.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@18.0.0-rc.3
  - @rocket.chat/ui-contexts@22.0.0-rc.3

  </details>

## 22.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@18.0.0-rc.2
  - @rocket.chat/ui-contexts@22.0.0-rc.2

  </details>

## 22.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@18.0.0-rc.1
  - @rocket.chat/ui-contexts@22.0.0-rc.1

  </details>

## 22.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/ui-contexts@22.0.0-rc.0
  - @rocket.chat/ui-avatar@18.0.0-rc.0

  </details>

## 21.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@17.0.3
  - @rocket.chat/ui-contexts@21.0.3
  </details>

## 21.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@17.0.2
  - @rocket.chat/ui-contexts@21.0.2

  </details>

## 21.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/ui-avatar@17.0.1
    - @rocket.chat/ui-contexts@21.0.1
  </details>

## 21.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@21.0.0
  - @rocket.chat/ui-avatar@17.0.0

  </details>

## 21.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@17.0.0-rc.2
  - @rocket.chat/ui-contexts@21.0.0-rc.2

  </details>

## 21.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-avatar@17.0.0-rc.1
  - @rocket.chat/ui-contexts@21.0.0-rc.1

  </details>

## 21.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@21.0.0-rc.0
  - @rocket.chat/ui-avatar@17.0.0-rc.0

## 20.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.3
  - @rocket.chat/ui-avatar@16.0.3
  </details>

## 20.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.2
  - @rocket.chat/ui-avatar@16.0.2

  </details>

## 20.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.1
  - @rocket.chat/ui-avatar@16.0.1

  </details>

## 20.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0
  - @rocket.chat/ui-avatar@16.0.0

  </details>

## 20.0.0-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.9
  - @rocket.chat/ui-avatar@16.0.0-rc.9

  </details>

## 20.0.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.8
  - @rocket.chat/ui-avatar@16.0.0-rc.8

  </details>

## 20.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.7
  - @rocket.chat/ui-avatar@16.0.0-rc.7

  </details>

## 20.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.6
  - @rocket.chat/ui-avatar@16.0.0-rc.6

  </details>

## 20.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.5
  - @rocket.chat/ui-avatar@16.0.0-rc.5

  </details>

## 20.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.4
  - @rocket.chat/ui-avatar@16.0.0-rc.4

  </details>

## 20.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.3
  - @rocket.chat/ui-avatar@16.0.0-rc.3

  </details>

## 20.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.2
  - @rocket.chat/ui-avatar@16.0.0-rc.2

  </details>

## 20.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.1
  - @rocket.chat/ui-avatar@16.0.0-rc.1
  </details>

## 20.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@20.0.0-rc.0
  - @rocket.chat/ui-avatar@16.0.0-rc.0

  </details>

## 19.0.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.4
  - @rocket.chat/ui-avatar@15.0.4
  </details>

## 19.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.3
  - @rocket.chat/ui-avatar@15.0.3
  </details>

## 19.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.2
  - @rocket.chat/ui-avatar@15.0.2

  </details>

## 19.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.1
  - @rocket.chat/ui-avatar@15.0.1

  </details>

## 19.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0
  - @rocket.chat/ui-avatar@15.0.0

  </details>

## 19.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.6
  - @rocket.chat/ui-avatar@15.0.0-rc.6

  </details>

## 19.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.5
  - @rocket.chat/ui-avatar@15.0.0-rc.5

  </details>

## 19.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.4
  - @rocket.chat/ui-avatar@15.0.0-rc.4

  </details>

## 19.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.3
  - @rocket.chat/ui-avatar@15.0.0-rc.3
  </details>

## 18.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.2
  - @rocket.chat/ui-avatar@14.0.2
  </details>

## 18.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.1
  - @rocket.chat/ui-avatar@14.0.1
  </details>

## 19.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.2
  - @rocket.chat/ui-avatar@15.0.0-rc.2

  </details>

## 19.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.1
  - @rocket.chat/ui-avatar@15.0.0-rc.1

  </details>

## 19.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@19.0.0-rc.0
  - @rocket.chat/ui-avatar@15.0.0-rc.0

## 18.0.0

### Patch Changes

- <details><summary>Updated dependencies [1eeb139158fcd621a2b8d3a7de5bb512e659261d, d8eb824d242cbbeafb11b1c4a806860e4541ba79, 4690c55d8e379d0bd5dfa444f3e0a4175e88d8de]:</summary>
  - @rocket.chat/ui-contexts@18.0.0
  - @rocket.chat/ui-avatar@14.0.0

  </details>

## 18.0.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.8
  - @rocket.chat/ui-avatar@14.0.0-rc.8

  </details>

## 18.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.7
  - @rocket.chat/ui-avatar@14.0.0-rc.7

  </details>

## 18.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.6
  - @rocket.chat/ui-avatar@14.0.0-rc.6

  </details>

## 18.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.5
  - @rocket.chat/ui-avatar@14.0.0-rc.5

  </details>

## 18.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.4
  - @rocket.chat/ui-avatar@14.0.0-rc.4

  </details>

## 18.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.3
  - @rocket.chat/ui-avatar@14.0.0-rc.3

  </details>

## 18.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.2
  - @rocket.chat/ui-avatar@14.0.0-rc.2

  </details>

## 18.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.1
  - @rocket.chat/ui-avatar@14.0.0-rc.1

  </details>

## 18.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [1eeb139158fcd621a2b8d3a7de5bb512e659261d, d8eb824d242cbbeafb11b1c4a806860e4541ba79, 4690c55d8e379d0bd5dfa444f3e0a4175e88d8de]:</summary>
  - @rocket.chat/ui-contexts@18.0.0-rc.0
  - @rocket.chat/ui-avatar@14.0.0-rc.0

  </details>

## 17.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.1
  - @rocket.chat/ui-avatar@13.0.1

  </details>

## 17.0.0

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff]:</summary>
  - @rocket.chat/ui-avatar@13.0.0
  - @rocket.chat/ui-contexts@17.0.0

  </details>

## 17.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.0-rc.5
  - @rocket.chat/ui-avatar@13.0.0-rc.5

  </details>

## 17.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.0-rc.4
  - @rocket.chat/ui-avatar@13.0.0-rc.4

  </details>

## 17.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.0-rc.3
  - @rocket.chat/ui-avatar@13.0.0-rc.3

  </details>

## 17.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.0-rc.2
  - @rocket.chat/ui-avatar@13.0.0-rc.2

  </details>

## 17.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@17.0.0-rc.1
  - @rocket.chat/ui-avatar@13.0.0-rc.1

  </details>

## 17.0.0-rc.0

### Patch Changes

- ([#35286](https://github.com/RocketChat/Rocket.Chat/pull/35286)) Bumps fuselage and related packages versions to use the most recent releases of each package, especially the fix for the missing track of the fuselage slider component

- <details><summary>Updated dependencies [c7b21f1c1e479533a208771f3e15f064f2c7e3ff]:</summary>
  - @rocket.chat/ui-avatar@13.0.0-rc.0
  - @rocket.chat/ui-contexts@17.0.0-rc.0

  </details>

## 16.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.1
  - @rocket.chat/ui-avatar@12.0.1

  </details>

## 16.0.0

### Patch Changes

- ([#35120](https://github.com/RocketChat/Rocket.Chat/pull/35120)) Fixes behavior of app updates that would save undesired field changes to documents

- ([#33141](https://github.com/RocketChat/Rocket.Chat/pull/33141)) Fixes an issue where video conf message block wasn't considering display avatars preference

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.0
  - @rocket.chat/ui-avatar@12.0.0

  </details>

## 16.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.0-rc.5
  - @rocket.chat/ui-avatar@12.0.0-rc.5

  </details>

## 16.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.0-rc.4
  - @rocket.chat/ui-avatar@12.0.0-rc.4

  </details>

## 16.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.0-rc.3
  - @rocket.chat/ui-avatar@12.0.0-rc.3
  </details>

## 16.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.0-rc.2
  - @rocket.chat/ui-avatar@12.0.0-rc.2

  </details>

## 16.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.0-rc.1
  - @rocket.chat/ui-avatar@12.0.0-rc.1

  </details>

## 16.0.0-rc.0

### Patch Changes

- ([#35120](https://github.com/RocketChat/Rocket.Chat/pull/35120)) Fixes behavior of app updates that would save undesired field changes to documents

- ([#33141](https://github.com/RocketChat/Rocket.Chat/pull/33141)) Fixes an issue where video conf message block wasn't considering display avatars preference

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@16.0.0-rc.0
  - @rocket.chat/ui-avatar@12.0.0-rc.0

  </details>

## 15.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.3
  - @rocket.chat/ui-avatar@11.0.3

  </details>

## 15.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.2
  - @rocket.chat/ui-avatar@11.0.2

  </details>

## 15.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.1
  - @rocket.chat/ui-avatar@11.0.1

  </details>

## 15.0.0

### Patch Changes

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca]:</summary>
  - @rocket.chat/ui-contexts@15.0.0
  - @rocket.chat/ui-avatar@11.0.0

  </details>

## 15.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.0-rc.5
  - @rocket.chat/ui-avatar@11.0.0-rc.5

  </details>

## 15.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.0-rc.4
  - @rocket.chat/ui-avatar@11.0.0-rc.4

  </details>

## 15.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.0-rc.3
  - @rocket.chat/ui-avatar@11.0.0-rc.3

  </details>

## 15.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.0-rc.2
  - @rocket.chat/ui-avatar@11.0.0-rc.2

  </details>

## 15.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@15.0.0-rc.1
  - @rocket.chat/ui-avatar@11.0.0-rc.1

  </details>

## 15.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca]:</summary>
  - @rocket.chat/ui-contexts@15.0.0-rc.0
  - @rocket.chat/ui-avatar@11.0.0-rc.0

  </details>

## 14.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@14.0.1
  - @rocket.chat/ui-avatar@10.0.1

  </details>

## 14.0.0

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, c43220dcd8c1df86a6143d6553964ad2173903b3, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e]:</summary>
  - @rocket.chat/ui-contexts@14.0.0
  - @rocket.chat/ui-avatar@10.0.0

  </details>

## 14.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@14.0.0-rc.3
  - @rocket.chat/ui-avatar@10.0.0-rc.3

  </details>

## 14.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies [c43220dcd8c1df86a6143d6553964ad2173903b3]:</summary>
  - @rocket.chat/ui-contexts@14.0.0-rc.2
  - @rocket.chat/ui-avatar@10.0.0-rc.2

  </details>

## 14.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@14.0.0-rc.1
  - @rocket.chat/ui-avatar@10.0.0-rc.1

  </details>

## 14.0.0-rc.0

### Patch Changes

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes an error where the engine would not retry a subprocess restart if the last attempt failed

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes error propagation when trying to get the status of apps in some cases

- ([#34205](https://github.com/RocketChat/Rocket.Chat/pull/34205)) Fixes wrong data being reported to total failed apps metrics and statistics

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e]:</summary>
  - @rocket.chat/ui-contexts@14.0.0-rc.0
  - @rocket.chat/ui-avatar@10.0.0-rc.0

  </details>

## 13.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@13.0.0
  - @rocket.chat/ui-avatar@9.0.0

  </details>

## 13.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@13.0.0-rc.3
  - @rocket.chat/ui-avatar@9.0.0-rc.3

  </details>

## 13.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@13.0.0-rc.2
  - @rocket.chat/ui-avatar@9.0.0-rc.2

  </details>

## 13.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@13.0.0-rc.1
  - @rocket.chat/ui-avatar@9.0.0-rc.1

  </details>

## 13.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@13.0.0-rc.0
  - @rocket.chat/ui-avatar@9.0.0-rc.0

  </details>

## 12.0.0

### Minor Changes

- ([#33592](https://github.com/RocketChat/Rocket.Chat/pull/33592)) Adds ability to collapse/expand sidebar groups

### Patch Changes

- <details><summary>Updated dependencies [9274cf4586]:</summary>
  - @rocket.chat/ui-avatar@8.0.0
  - @rocket.chat/ui-contexts@12.0.0

  </details>

## 12.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.6
  - @rocket.chat/ui-avatar@8.0.0-rc.6

  </details>

## 12.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.5
  - @rocket.chat/ui-avatar@8.0.0-rc.5

  </details>

## 12.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.4
  - @rocket.chat/ui-avatar@8.0.0-rc.4

  </details>

## 12.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.3
  - @rocket.chat/ui-avatar@8.0.0-rc.3

  </details>

## 12.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.2
  - @rocket.chat/ui-avatar@8.0.0-rc.2

  </details>

## 12.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@12.0.0-rc.1
  - @rocket.chat/ui-avatar@8.0.0-rc.1

  </details>

## 12.0.0-rc.0

### Minor Changes

- ([#33592](https://github.com/RocketChat/Rocket.Chat/pull/33592)) Adds ability to collapse/expand sidebar groups

### Patch Changes

- <details><summary>Updated dependencies [9274cf4586]:</summary>
  - @rocket.chat/ui-avatar@8.0.0-rc.0
  - @rocket.chat/ui-contexts@12.0.0-rc.0

  </details>

## 11.0.0

### Minor Changes

- ([#32821](https://github.com/RocketChat/Rocket.Chat/pull/32821)) Replaced new `SidebarV2` components under feature preview

### Patch Changes

- <details><summary>Updated dependencies [cd0d50016e]:</summary>
  - @rocket.chat/ui-avatar@7.0.0
  - @rocket.chat/ui-contexts@11.0.0

  </details>

## 11.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@11.0.0-rc.6
  - @rocket.chat/ui-avatar@7.0.0-rc.6

  </details>

## 11.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@11.0.0-rc.5
  - @rocket.chat/ui-avatar@7.0.0-rc.5

  </details>

## 11.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@11.0.0-rc.4
  - @rocket.chat/ui-avatar@7.0.0-rc.4

  </details>

## 11.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@11.0.0-rc.3
  - @rocket.chat/ui-avatar@7.0.0-rc.3

  </details>

## 11.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@11.0.0-rc.2
  - @rocket.chat/ui-avatar@7.0.0-rc.2

  </details>

## 11.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@11.0.0-rc.1
  - @rocket.chat/ui-avatar@7.0.0-rc.1

  </details>

## 11.0.0-rc.0

### Minor Changes

- ([#32821](https://github.com/RocketChat/Rocket.Chat/pull/32821)) Replaced new `SidebarV2` components under feature preview

### Patch Changes

- <details><summary>Updated dependencies [cd0d50016e]:</summary>
  - @rocket.chat/ui-avatar@7.0.0-rc.0
  - @rocket.chat/ui-contexts@11.0.0-rc.0

  </details>

## 10.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@10.0.1
  - @rocket.chat/ui-avatar@6.0.1

  </details>

## 10.0.0

### Patch Changes

- ([#32968](https://github.com/RocketChat/Rocket.Chat/pull/32968)) Bumped @rocket.chat/fuselage that fixes the Menu onPointerUp event behavior

- <details><summary>Updated dependencies [8ea6517c4e]:</summary>
  - @rocket.chat/ui-avatar@6.0.0
  - @rocket.chat/ui-contexts@10.0.0

  </details>

## 10.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@10.0.0-rc.6
  - @rocket.chat/ui-avatar@6.0.0-rc.6

  </details>

## 10.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@10.0.0-rc.5
  - @rocket.chat/ui-avatar@6.0.0-rc.5

  </details>

## 10.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@10.0.0-rc.4
  - @rocket.chat/ui-avatar@6.0.0-rc.4

  </details>

## 10.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@10.0.0-rc.3
  - @rocket.chat/ui-avatar@6.0.0-rc.3

  </details>

## 10.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@10.0.0-rc.2
  - @rocket.chat/ui-avatar@6.0.0-rc.2

  </details>

## 10.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@10.0.0-rc.1
  - @rocket.chat/ui-avatar@6.0.0-rc.1

  </details>

## 10.0.0-rc.0

### Patch Changes

- ([#32968](https://github.com/RocketChat/Rocket.Chat/pull/32968)) Bumped @rocket.chat/fuselage that fixes the Menu onPointerUp event behavior

- <details><summary>Updated dependencies [8ea6517c4e]:</summary>
  - @rocket.chat/ui-avatar@6.0.0-rc.0
  - @rocket.chat/ui-contexts@10.0.0-rc.0

  </details>

## 9.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.2
  - @rocket.chat/ui-avatar@5.0.2

  </details>

## 9.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.1
  - @rocket.chat/ui-avatar@5.0.1

  </details>

## 9.0.0

### Minor Changes

- ([#32793](https://github.com/RocketChat/Rocket.Chat/pull/32793)) New Feature: Video Conference Persistent Chat.
  This feature provides a discussion id for conference provider apps to store the chat messages exchanged during the conferences, so that those users may then access those messages again at any time through Rocket.Chat.

### Patch Changes

- <details><summary>Updated dependencies [2d89a0c448, 4e8aa575a6]:</summary>
  - @rocket.chat/ui-contexts@9.0.0
  - @rocket.chat/ui-avatar@5.0.0

  </details>

## 9.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.0-rc.6
  - @rocket.chat/ui-avatar@5.0.0-rc.6

  </details>

## 9.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.0-rc.5
  - @rocket.chat/ui-avatar@5.0.0-rc.5

  </details>

## 9.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.0-rc.4
  - @rocket.chat/ui-avatar@5.0.0-rc.4

  </details>

## 9.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.0-rc.3
  - @rocket.chat/ui-avatar@5.0.0-rc.3

  </details>

## 9.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.0-rc.2
  - @rocket.chat/ui-avatar@5.0.0-rc.2

  </details>

## 9.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@9.0.0-rc.1
  - @rocket.chat/ui-avatar@5.0.0-rc.1

  </details>

## 9.0.0-rc.0

### Minor Changes

- ([#32793](https://github.com/RocketChat/Rocket.Chat/pull/32793)) New Feature: Video Conference Persistent Chat.
  This feature provides a discussion id for conference provider apps to store the chat messages exchanged during the conferences, so that those users may then access those messages again at any time through Rocket.Chat.

### Patch Changes

- <details><summary>Updated dependencies [2d89a0c448, 4e8aa575a6]:</summary>
  - @rocket.chat/ui-contexts@9.0.0-rc.0
  - @rocket.chat/ui-avatar@5.0.0-rc.0

  </details>

## 8.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.2
  - @rocket.chat/ui-avatar@4.0.2

  </details>

## 8.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.1
  - @rocket.chat/ui-avatar@4.0.1

  </details>

## 8.0.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [4f72d62aa7]:</summary>
  - @rocket.chat/ui-contexts@8.0.0
  - @rocket.chat/ui-avatar@4.0.0

  </details>

## 8.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.7
  - @rocket.chat/ui-avatar@4.0.0-rc.7

  </details>

## 8.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.6
  - @rocket.chat/ui-avatar@4.0.0-rc.6

  </details>

## 8.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.5
  - @rocket.chat/ui-avatar@4.0.0-rc.5

  </details>

## 8.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.4
  - @rocket.chat/ui-avatar@4.0.0-rc.4

  </details>

## 8.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.3
  - @rocket.chat/ui-avatar@4.0.0-rc.3

  </details>

## 8.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.2
  - @rocket.chat/ui-avatar@4.0.0-rc.2

  </details>

## 8.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.1
  - @rocket.chat/ui-avatar@4.0.0-rc.1

  </details>

## 8.0.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [4f72d62aa7]:</summary>
  - @rocket.chat/ui-contexts@8.0.0-rc.0
  - @rocket.chat/ui-avatar@4.0.0-rc.0

## 7.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@7.0.3
  - @rocket.chat/ui-avatar@3.0.3

  </details>

## 7.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@7.0.2
  - @rocket.chat/ui-avatar@3.0.2

  </details>

## 7.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@7.0.1
  - @rocket.chat/ui-avatar@3.0.1

  </details>

## 7.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@7.0.0
  - @rocket.chat/ui-avatar@3.0.0

  </details>

## 7.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@7.0.0-rc.2
  - @rocket.chat/ui-avatar@3.0.0-rc.2

  </details>

## 7.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@7.0.0-rc.1
  - @rocket.chat/ui-avatar@3.0.0-rc.1

  </details>

## 7.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@7.0.0-rc.0
  - @rocket.chat/ui-avatar@3.0.0-rc.0

  </details>

## 6.0.0

### Patch Changes

- <details><summary>Updated dependencies [c0d54d742a]:</summary>
  - @rocket.chat/ui-contexts@6.0.0
  - @rocket.chat/ui-avatar@2.0.0

  </details>

## 6.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@6.0.0-rc.2
  - @rocket.chat/ui-avatar@2.0.0-rc.2

  </details>

## 6.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@6.0.0-rc.1
  - @rocket.chat/ui-avatar@2.0.0-rc.1

  </details>

## 6.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c0d54d742a]:</summary>
  - @rocket.chat/ui-contexts@6.0.0-rc.0
  - @rocket.chat/ui-avatar@2.0.0-rc.0

## 5.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.2
  - @rocket.chat/ui-avatar@1.0.2
  </details>

## 5.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.1
  - @rocket.chat/ui-avatar@1.0.1

  </details>

## 5.0.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0
  - @rocket.chat/ui-avatar@1.0.0

  </details>

## 5.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.4
  - @rocket.chat/ui-avatar@1.0.0-rc.4

  </details>

## 5.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.3
  - @rocket.chat/ui-avatar@1.0.0-rc.3

  </details>

## 5.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.2
  - @rocket.chat/ui-avatar@1.0.0-rc.2

  </details>

## 5.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.1
  - @rocket.chat/ui-avatar@1.0.0-rc.1

  </details>

## 5.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@5.0.0-rc.0
  - @rocket.chat/ui-avatar@1.0.0-rc.0

  </details>

## 4.0.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.6

  </details>

## 4.0.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.5

  </details>

## 4.0.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.4

  </details>

## 4.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.3

  </details>

## 4.0.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.2

  </details>

## 4.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.1

  </details>

## 4.0.0

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- <details><summary>Updated dependencies [b223cbde14, b2b0035162]:</summary>
  - @rocket.chat/ui-contexts@4.0.0

  </details>

## 4.0.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.0-rc.7

  </details>

## 4.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.0-rc.6

  </details>

## 4.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/ui-contexts@4.0.0-rc.5

  </details>

## 4.0.0-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.4

## 4.0.0-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.3

## 4.0.0-rc.2

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.2

## 4.0.0-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@4.0.0-rc.1

## 4.0.0-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- Updated dependencies [b223cbde14]
- Updated dependencies [b2b0035162]
  - @rocket.chat/ui-contexts@4.0.0-rc.0

## 3.0.3

### Patch Changes

- @rocket.chat/ui-contexts@3.0.3

## 3.0.2

### Patch Changes

- @rocket.chat/ui-contexts@3.0.2

## 3.0.1

### Patch Changes

- @rocket.chat/ui-contexts@3.0.1

## 3.0.0

### Patch Changes

- Updated dependencies [7da1edf866]
  - @rocket.chat/ui-contexts@3.0.0

## 3.0.0-rc.19

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.19

## 3.0.0-rc.18

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.18

## 3.0.0-rc.17

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.17

## 3.0.0-rc.16

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.16

## 3.0.0-rc.15

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.15

## 3.0.0-rc.14

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.14

## 3.0.0-rc.13

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.13

## 3.0.0-rc.12

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.12

## 3.0.0-rc.11

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.11

## 3.0.0-rc.10

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.10

## 3.0.0-rc.9

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.9

## 3.0.0-rc.8

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.8

## 3.0.0-rc.7

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.7

## 3.0.0-rc.6

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.6

## 3.0.0-rc.5

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.5

## 3.0.0-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.4

## 3.0.0-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.3

## 3.0.0-rc.2

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.2

## 3.0.0-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@3.0.0-rc.1

## 3.0.0-rc.0

### Patch Changes

- Updated dependencies [7da1edf866]
  - @rocket.chat/ui-contexts@3.0.0-rc.0

## 2.0.8

### Patch Changes

- @rocket.chat/ui-contexts@2.0.8

## 2.0.7

### Patch Changes

- @rocket.chat/ui-contexts@2.0.7

## 2.0.6

### Patch Changes

- @rocket.chat/ui-contexts@2.0.6

## 2.0.5

### Patch Changes

- @rocket.chat/ui-contexts@2.0.5

## 2.0.4

### Patch Changes

- @rocket.chat/ui-contexts@2.0.4

## 2.0.3

### Patch Changes

- @rocket.chat/ui-contexts@2.0.3

## 2.0.2

### Patch Changes

- @rocket.chat/ui-contexts@2.0.2

## 2.0.1

### Patch Changes

- @rocket.chat/ui-contexts@2.0.1

## 2.0.0

### Patch Changes

- Updated dependencies [074db3b419]
- Updated dependencies [b8f3d5014f]
  - @rocket.chat/ui-contexts@2.0.0

## 2.0.0-rc.5

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.5

## 2.0.0-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.4

## 2.0.0-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.3

## 2.0.0-rc.2

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.2

## 2.0.0-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@2.0.0-rc.1

## 2.0.0-rc.0

### Patch Changes

- Updated dependencies [074db3b419]
- Updated dependencies [b8f3d5014f]
  - @rocket.chat/ui-contexts@2.0.0-rc.0

## 1.0.8

### Patch Changes

- @rocket.chat/ui-contexts@1.0.8

## 1.0.7

### Patch Changes

- @rocket.chat/ui-contexts@1.0.7

## 1.0.6

### Patch Changes

- @rocket.chat/ui-contexts@1.0.6

## 1.0.5

### Patch Changes

- @rocket.chat/ui-contexts@1.0.5

## 1.0.4

### Patch Changes

- @rocket.chat/ui-contexts@1.0.4

## 1.0.3

### Patch Changes

- @rocket.chat/ui-contexts@1.0.3

## 1.0.2

### Patch Changes

- @rocket.chat/ui-contexts@1.0.2

## 1.0.1

### Patch Changes

- @rocket.chat/ui-contexts@1.0.1

## 1.0.0

### Patch Changes

- Updated dependencies [e14ec50816]
- Updated dependencies [f76d514341]
  - @rocket.chat/ui-contexts@1.0.0

## 1.0.0-rc.10

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.10

## 1.0.0-rc.9

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.9

## 1.0.0-rc.8

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.8

## 1.0.0-rc.7

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.7

## 1.0.0-rc.6

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.6

## 1.0.0-rc.5

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.5

## 1.0.0-rc.4

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.4

## 1.0.0-rc.3

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.3

## 1.0.0-rc.2

### Patch Changes

- Updated dependencies [f76d514341]
  - @rocket.chat/ui-contexts@1.0.0-rc.2

## 1.0.0-rc.1

### Patch Changes

- @rocket.chat/ui-contexts@1.0.0-rc.1

## 1.0.0-rc.0

### Patch Changes

- Updated dependencies [e14ec50816]
  - @rocket.chat/ui-contexts@1.0.0-rc.0
