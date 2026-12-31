# @rocket.chat/ui-media

## 3.0.0-rc.0

### Minor Changes

- ([#44429](https://github.com/RocketChat/Rocket.Chat/pull/44429)) Adds drawing over a shared screen in native video calls: whoever shares can annotate their own screen with a pen, shapes and an eraser, and everyone in the call sees the drawing over that screen

- ([#43783](https://github.com/RocketChat/Rocket.Chat/pull/43783)) Adds background effects to native video calls: blur at three strengths, preset pictures and pictures of your own, chosen in a backgrounds panel before joining or during the call, and remembered for your next call. While an effect is chosen, the camera never goes out without it unless you agree.

- ([#43497](https://github.com/RocketChat/Rocket.Chat/pull/43497)) Adds zoom and fullscreen controls to the shared screen on the stage of native LiveKit calls. Zoom in from the buttons, ctrl+wheel or a trackpad pinch (not in Safari), then drag or use the arrow keys to move around the zoomed screen.

### Patch Changes

- ([#44499](https://github.com/RocketChat/Rocket.Chat/pull/44499)) Fixes the device menus of native video calls announcing every camera, microphone, speaker and choice as not selected to screen readers.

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

- <details><summary>Updated dependencies [326d4bd3842f4c2150fb945ef758e22a5994f4c0, 704b6bbb90ede761db95da99cb2fd56a918dc24d, c6ab45e3e01aab5e80c471874b78b4af388a75db, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 5ce096236dc797e68367d426f381c7ed44a64d5d, 3e4ae5c19f4e1013185d9da408d012f1cb865d0b, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 5a67fbef25e46a7102980f8b2eff446144ca7592, 5a67fbef25e46a7102980f8b2eff446144ca7592, 7bd48dbab6b31728011c069f2ff9016ad7443699, 5a67fbef25e46a7102980f8b2eff446144ca7592, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, 2ae248036502e86bba296913951b20db399952cb, 40a6b86ae6ead46c4d358befa6356cab4837574c, 9cbd30d603f6b08f23bfc1e92254c1833bf330f9, e4a10bb6d5c257728ef5068ccf9ec8733eed3dca, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 340ad0f12afa488d58c055994da85966acaf61ad, acee05d3c725be775d3a99bceb9b0ff8ac6e795e, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, 22423b65f814b0e006325f8ffea920c642c913c6, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6999db88a3ecb7005952f97f0dcefaa3ad68f518, a51d859fa065717ba5e20caee0eba10c0632e8ac, 63b538057163ed1af34956959d1f79f75d0a4874, 156b72d9770e97de49cae8427f4cf710f4f63474, 7bd48dbab6b31728011c069f2ff9016ad7443699, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 6501c358db3a075e7f373cab068b2ff9216b619e, 1af665c94c0394ac8e6b7d7c3c93a4f30ebe25e1, 2ae248036502e86bba296913951b20db399952cb, 6501c358db3a075e7f373cab068b2ff9216b619e, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 137683dedb5bbd72bc75cf1fa73f70ef351ba23c, ebf0e8bc27a4b9130f3428a5d1e9211d4afc7073, 76de24ff24d804e56ec89d66d0da3bb648e1833d, 704b6bbb90ede761db95da99cb2fd56a918dc24d, 6501c358db3a075e7f373cab068b2ff9216b619e, a160b43e7603f283d4dc98e4879ecba4e7a6a7ec, fdc395a869f436ab2a60c4cf6500736445617408, 83d27552e98cb956399df4afd3815aa6175c731f, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 65aaceefe4eb1104e2e72927df187d294b594d2a, a5a71884a76c79984bcfd91f90ca09c7428b844c, 24f831aa75989d0a3c45ea6391bcf87b6f371f6d, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, f88f985cd19bca846270ca2542fd5fa105899139, a5bedf40a77ef9cd0afd7d0672ff7a46bdd6ed54, 780264b9259638c85988ad820dde4d0901f67521, a7265e759488a42290c2b8face50d40e599b8651, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, faa84602d0e568cf50ac28fa49942d37552099eb, dc1cf46b4ad9fc3ca2535ce9d9c9c662232a5d65, f991bbe4e0ad1b10a444762115ab83c3a404eac6, f8b6c3513b2bb86d6ad75b515b718e91726469f7, ee40f086971ba0cb5e59dc6a824cc6d000657198, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, bd14d29f333dd9914091198b5c8456752c3e07e6, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 7d61a56752bf5cef502d036ad1558343bf1cfc08, 326d4bd3842f4c2150fb945ef758e22a5994f4c0]:</summary>
  - @rocket.chat/fuselage@3.0.0-rc.0
  - @rocket.chat/ui-contexts@38.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.45.0-rc.0
  - @rocket.chat/ui-client@38.0.0-rc.0
  - @rocket.chat/icons@0.54.0-rc.0

  </details>

## 2.0.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, 34234f0163d4052dc611034b4dd5d18971a973d8, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0
  - @rocket.chat/icons@0.53.0
  - @rocket.chat/css-in-js@0.34.0
  - @rocket.chat/ui-client@37.0.0
  - @rocket.chat/ui-contexts@37.0.0
  - @rocket.chat/fuselage-hooks@0.44.1

  </details>

## 2.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, 34234f0163d4052dc611034b4dd5d18971a973d8, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0-rc.0
  - @rocket.chat/icons@0.53.0-rc.0
  - @rocket.chat/css-in-js@0.34.0-rc.0
  - @rocket.chat/ui-client@37.0.0-rc.0
  - @rocket.chat/ui-contexts@37.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.1-rc.0

  </details>

## 1.0.0

### Minor Changes

- ([#42443](https://github.com/RocketChat/Rocket.Chat/pull/42443)) Adds optional call features to LiveKit video conference calls:
  - A notice and a reminder tone when speaking while muted, a chime when someone joins a small call, and live voice activity on the microphone button, the members list and each tile
  - A video quality choice (Auto, 1080p, 720p, 360p, 180p) in the preflight and in-call camera menus
  - Spotlight and sidebar layouts, active-speaker detection, and shared screens featured on the stage
  - A "Connection info" panel with connection, bandwidth and per-participant stats
  - Reactions, raised hands, and requests to mute other participants

### Patch Changes

- <details><summary>Updated dependencies [80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, c637a035450ca2241bb04692f276921592e513f6, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, 2d3331be63dde3449245963c33444dcb15fa8869, f5e483d062fed3e13b07ffd200ba5f04a88a4370, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a838cc5af0652f59d0ab30aa1a488abded0622b1, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, daa677895dad92d6aab1e84a09f190efd2755ef9, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 05e9b38a001919252360351f0bc3e46cc990a6ac, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/fuselage@1.0.0
  - @rocket.chat/ui-contexts@36.0.0
  - @rocket.chat/ui-client@36.0.0
  - @rocket.chat/fuselage-hooks@0.44.0
  - @rocket.chat/icons@0.52.0
  - @rocket.chat/css-in-js@0.33.3

  </details>

## 1.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies [5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4]:</summary>
  - @rocket.chat/fuselage@1.0.0-rc.1
  - @rocket.chat/ui-client@36.0.0-rc.1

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

- <details><summary>Updated dependencies [80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, c637a035450ca2241bb04692f276921592e513f6, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, 2d3331be63dde3449245963c33444dcb15fa8869, f5e483d062fed3e13b07ffd200ba5f04a88a4370, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a838cc5af0652f59d0ab30aa1a488abded0622b1, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, daa677895dad92d6aab1e84a09f190efd2755ef9, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 05e9b38a001919252360351f0bc3e46cc990a6ac, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/fuselage@1.0.0-rc.0
  - @rocket.chat/ui-contexts@36.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.0-rc.0
  - @rocket.chat/ui-client@36.0.0-rc.0
  - @rocket.chat/icons@0.52.0-rc.0
  - @rocket.chat/css-in-js@0.33.3-rc.0

  </details>
