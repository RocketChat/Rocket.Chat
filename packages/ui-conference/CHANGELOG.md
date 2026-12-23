# @rocket.chat/ui-conference

## 5.0.0-rc.0

### Minor Changes

- ([#43476](https://github.com/RocketChat/Rocket.Chat/pull/43476)) Previews new chat messages over the call while the call's chat is closed, so people in a call notice what others write. Each preview shows who sent it and what they said, goes away after a few seconds unless hovered or focused, and opens the chat at that message when clicked.

- ([#42724](https://github.com/RocketChat/Rocket.Chat/pull/42724)) Adds native video calls in Matrix-federated rooms: with `Federation_Service_MatrixRTC_Enabled` on, members of every homeserver in the room join the same call, each publishing on their own server's LiveKit, and Rocket.Chat and Element Call users see and hear each other, including raised hands and reactions

- ([#43788](https://github.com/RocketChat/Rocket.Chat/pull/43788)) Adds pinning to native video calls: pin any tile, a participant or a shared screen, to keep it as the large view, only for yourself

- ([#44284](https://github.com/RocketChat/Rocket.Chat/pull/44284)) Adds audio to screen sharing in native video calls: the audio the browser's picker lets through is shared with the screen, and the sharer can mute it from their own screen

- ([#44429](https://github.com/RocketChat/Rocket.Chat/pull/44429)) Adds drawing over a shared screen in native video calls: whoever shares can annotate their own screen with a pen, shapes and an eraser, and everyone in the call sees the drawing over that screen

- ([#43783](https://github.com/RocketChat/Rocket.Chat/pull/43783)) Adds background effects to native video calls: blur at three strengths, preset pictures and pictures of your own, chosen in a backgrounds panel before joining or during the call, and remembered for your next call. While an effect is chosen, the camera never goes out without it unless you agree.

- ([#44285](https://github.com/RocketChat/Rocket.Chat/pull/44285)) Adds keyboard shortcuts to the video conference window. In every call: show or hide the chat (`Ctrl + Alt + C`) and the participants (`Ctrl + Alt + P`). In calls that run in the window (LiveKit): mute or unmute the microphone (`Ctrl/⌘ + D`), turn the camera on or off (`Ctrl/⌘ + E`), raise or lower the hand (`Ctrl + Alt + H`), and push to talk by holding `Space` once it is turned on in the microphone menu. `Shift + ?` lists them in the window.

- ([#43497](https://github.com/RocketChat/Rocket.Chat/pull/43497)) Adds zoom and fullscreen controls to the shared screen on the stage of native LiveKit calls. Zoom in from the buttons, ctrl+wheel or a trackpad pinch (not in Safari), then drag or use the arrow keys to move around the zoomed screen.

### Patch Changes

- ([#43671](https://github.com/RocketChat/Rocket.Chat/pull/43671)) Renders `Item` and its parts (`ItemGroup`, `ItemGroupHeader`, `ItemGroupTitle`, `ItemContent`, `ItemRow`, `ItemMedia`, `ItemIcon`, `ItemTitle`, `ItemDescription`, `ItemMeta`, `ItemLink`, `ItemActions`, `ItemDivider`, `ItemDragHandle`, `ItemDropSlot`) with Tamagui frames compiled to static CSS. The rows built on them (messages, sidebar and side panel rows, options, menu items, toasts) look the same, except that a row holding an `ItemLink` shows the pointer and the hover surface only when it is `interactive`: a toast holding a link shows the pointer over the link only.

  ### Breaking for npm consumers
  - `is` is a closed set of tags per part: `Item` `div`, `li`, `a`, `label`; `ItemGroup` `div`, `ul`, `ol`; `ItemGroupHeader`, `ItemDivider`, `ItemDropSlot` `div`, `li`; `ItemGroupTitle` `div`, `button`, `h2`, `h3`, `h4`; `ItemTitle` `div`, `span`, `label`; `ItemDescription`, `ItemMeta` `div`, `span`; `ItemLink` `a`, `button`. `ItemContent`, `ItemRow`, `ItemMedia`, `ItemIcon`, `ItemActions` and `ItemDragHandle` no longer take `is`.
  - Each part takes a neutral contract (`children`, `role`, the ARIA states of a button or a link, `testID`, `ref`, `onPress`) plus, on the web, `id`, `className`, `title`, `tabIndex`, `data-*` and the pointer, keyboard and focus handlers. `Item` also takes `href`, `target`, `rel`, `download`, `value`, `onPointerMove`, `onClickCapture` and `onDragStartCapture`; `ItemLink` takes the attributes of its `a` or its `button`; `ItemTitle` takes `htmlFor`. Any other HTML attribute no longer type-checks and is not forwarded. The same holds for the message, sidebar, side panel, option and toast parts that render an `Item` part: they now take that part's props.
  - `onPress` is the press; `onClick` still works and is deprecated.
  - `style` is no longer accepted. The one exception is `ItemGroup`, which takes the offsets a virtualizer gives the list it renders (`boxSizing`, `marginTop`, `paddingTop`, `paddingBottom`, `visibility`) and drops any other key.
  - A row that holds an `ItemLink`, a button or any other target no longer finds it by itself: pass `interactive` to get the hover surface. A row with `onPress`, a row rendered as `a`, an option and a menu item still react without it.
  - A row counts the lines of the `ItemContent` among its children; content rendered by another component reports itself after the first render. Pass `multiline` to a row whose content is behind another component to skip that second render.
  - `ItemActions reveal='hover'` stay shown while the focus is inside something they opened, such as a menu, instead of while a descendant has `aria-expanded='true'`.
  - Two `ItemGroup` next to each other no longer get a margin between them: space them with the `gap` of the element that holds them.
  - `.rcx-item-drag-preview` goes on an element around the copy of the dragged row, not on the copy.
  - The `--rcx-item-*` custom properties are gone: the theme hooks (`--rcx-item-color-*`, `--rcx-item-group-*`, `--rcx-item-drag-preview-color-surface`) and the layout inputs (`--rcx-item-gap`, `--rcx-item-inset-inline`). A class that sets a property a part's frame sets no longer applies; use a variation.
  - New variations: `Item editing`, `ItemRow fixedHeight`, `ItemMedia variant='slot'`, `ItemActions justify`, `ItemGroupHeader interactive`, `ItemGroup hidden`.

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

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 326d4bd3842f4c2150fb945ef758e22a5994f4c0, 704b6bbb90ede761db95da99cb2fd56a918dc24d, c6ab45e3e01aab5e80c471874b78b4af388a75db, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 5ce096236dc797e68367d426f381c7ed44a64d5d, 63dbf897f5096504b93d22acdce031233f2084b9, 3e4ae5c19f4e1013185d9da408d012f1cb865d0b, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 5a67fbef25e46a7102980f8b2eff446144ca7592, 5a67fbef25e46a7102980f8b2eff446144ca7592, 7bd48dbab6b31728011c069f2ff9016ad7443699, 5a67fbef25e46a7102980f8b2eff446144ca7592, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, d147c01ba6eb5fa87c36b7bd87c523e91bc148b5, 2ae248036502e86bba296913951b20db399952cb, 40a6b86ae6ead46c4d358befa6356cab4837574c, 9cbd30d603f6b08f23bfc1e92254c1833bf330f9, e4a10bb6d5c257728ef5068ccf9ec8733eed3dca, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 340ad0f12afa488d58c055994da85966acaf61ad, acee05d3c725be775d3a99bceb9b0ff8ac6e795e, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, 9697d22af5a457ee03bb6831ae7e7244ab40e12a, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, 22423b65f814b0e006325f8ffea920c642c913c6, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6999db88a3ecb7005952f97f0dcefaa3ad68f518, a51d859fa065717ba5e20caee0eba10c0632e8ac, 63b538057163ed1af34956959d1f79f75d0a4874, 156b72d9770e97de49cae8427f4cf710f4f63474, 7bd48dbab6b31728011c069f2ff9016ad7443699, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, 44eee4842e17da53a9fb64ffb51c5e6a98d481f6, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 6501c358db3a075e7f373cab068b2ff9216b619e, 1af665c94c0394ac8e6b7d7c3c93a4f30ebe25e1, 2ae248036502e86bba296913951b20db399952cb, 6501c358db3a075e7f373cab068b2ff9216b619e, bb4b723a316eb88f1f4c002ea6461274bc1d4882, 137683dedb5bbd72bc75cf1fa73f70ef351ba23c, ebf0e8bc27a4b9130f3428a5d1e9211d4afc7073, 76de24ff24d804e56ec89d66d0da3bb648e1833d, 704b6bbb90ede761db95da99cb2fd56a918dc24d, 6501c358db3a075e7f373cab068b2ff9216b619e, a160b43e7603f283d4dc98e4879ecba4e7a6a7ec, fdc395a869f436ab2a60c4cf6500736445617408, 83d27552e98cb956399df4afd3815aa6175c731f, fdc395a869f436ab2a60c4cf6500736445617408, fdc395a869f436ab2a60c4cf6500736445617408, 65aaceefe4eb1104e2e72927df187d294b594d2a, a5a71884a76c79984bcfd91f90ca09c7428b844c, 24f831aa75989d0a3c45ea6391bcf87b6f371f6d, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, f88f985cd19bca846270ca2542fd5fa105899139, a5bedf40a77ef9cd0afd7d0672ff7a46bdd6ed54, 780264b9259638c85988ad820dde4d0901f67521, a7265e759488a42290c2b8face50d40e599b8651, 1fc5884a1fc3db467a654d3268dbd5e0873d243a, faa84602d0e568cf50ac28fa49942d37552099eb, 65872262bb2e868a9bdfe522d01e6774b4cca308, 4c18bdc30a70cd2e9898f2c5d4d288cf01108a09, 54acc30540137cabee6079ae7b19e856e44f796e, dc1cf46b4ad9fc3ca2535ce9d9c9c662232a5d65, f991bbe4e0ad1b10a444762115ab83c3a404eac6, f8b6c3513b2bb86d6ad75b515b718e91726469f7, ee40f086971ba0cb5e59dc6a824cc6d000657198, 222e1d6062e1489fd241fed1d27c90e5e30eb93c, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, bd14d29f333dd9914091198b5c8456752c3e07e6, 7e088e1ee369bc2d755f330fe374013a08ce56d5, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, 7d61a56752bf5cef502d036ad1558343bf1cfc08, 21c641fc23169830ff923a19268b1d896208a46d, 326d4bd3842f4c2150fb945ef758e22a5994f4c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/fuselage@3.0.0-rc.0
  - @rocket.chat/ui-media@3.0.0-rc.0
  - @rocket.chat/ui-contexts@38.0.0-rc.0
  - @rocket.chat/fuselage-forms@4.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.45.0-rc.0
  - @rocket.chat/ui-client@38.0.0-rc.0
  - @rocket.chat/ui-video-conf@38.0.0-rc.0
  - @rocket.chat/icons@0.54.0-rc.0
  - @rocket.chat/ui-avatar@34.0.0-rc.0

  </details>

## 4.0.0

### Patch Changes

- ([#43818](https://github.com/RocketChat/Rocket.Chat/pull/43818)) Replaces `Modal`'s `wrapper` and `wrapperFunction` with `onSubmit` and `formId`: `Modal` renders its own surface, as a `form` when `onSubmit` is given. The handler takes no event, and `Modal` prevents the browser's own submission. `GenericModal`'s `wrapperFunction` becomes `onSubmit`, and the app's `ModalForm` is removed.

  ### Breaking for npm consumers
  - `Modal` no longer accepts `wrapper` or `wrapperFunction`. Pass `onSubmit` (and `formId` when the form needs an `id`) instead of rendering a `form` yourself.
  - `GenericModal` no longer accepts `wrapperFunction`. Pass `onSubmit`; the confirm button is still a `type='submit'` button when it is given.

- ([#43473](https://github.com/RocketChat/Rocket.Chat/pull/43473)) Fixes native calls showing reactions under the speaking ring, a red "You are muted" notice, and chat panel corners that didn't match the tiles

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, 46cba6391140d334aecbe764a0fc3341feb27ce9, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, 25a232e58bd49fa2cbad86f13a8e935c0a703170, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0
  - @rocket.chat/icons@0.53.0
  - @rocket.chat/css-in-js@0.34.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/ui-client@37.0.0
  - @rocket.chat/ui-contexts@37.0.0
  - @rocket.chat/styled@0.35.0
  - @rocket.chat/fuselage-forms@3.0.0
  - @rocket.chat/ui-avatar@33.0.0
  - @rocket.chat/ui-media@2.0.0
  - @rocket.chat/ui-video-conf@37.0.0
  - @rocket.chat/fuselage-hooks@0.44.1

  </details>

## 4.0.0-rc.0

### Patch Changes

- ([#43818](https://github.com/RocketChat/Rocket.Chat/pull/43818)) Replaces `Modal`'s `wrapper` and `wrapperFunction` with `onSubmit` and `formId`: `Modal` renders its own surface, as a `form` when `onSubmit` is given. The handler takes no event, and `Modal` prevents the browser's own submission. `GenericModal`'s `wrapperFunction` becomes `onSubmit`, and the app's `ModalForm` is removed.

  ### Breaking for npm consumers
  - `Modal` no longer accepts `wrapper` or `wrapperFunction`. Pass `onSubmit` (and `formId` when the form needs an `id`) instead of rendering a `form` yourself.
  - `GenericModal` no longer accepts `wrapperFunction`. Pass `onSubmit`; the confirm button is still a `type='submit'` button when it is given.

- ([#43473](https://github.com/RocketChat/Rocket.Chat/pull/43473)) Fixes native calls showing reactions under the speaking ring, a red "You are muted" notice, and chat panel corners that didn't match the tiles

- <details><summary>Updated dependencies [34234f0163d4052dc611034b4dd5d18971a973d8, 25a57072d42d76566eb34d086c3ae09060d09e86, 34234f0163d4052dc611034b4dd5d18971a973d8, 183bca8af1fc26ab280120fef087f72f92982302, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 65784586850ac2bddf383225524cc70eede65825, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 50a86d79876838745564b1adaf2d8409cb50c9a3, 25a57072d42d76566eb34d086c3ae09060d09e86, 9fe037ae8446c6aa6ac3149ce7c954a8698c721c, 17c06737ed3699493e9e88aca0eca9fd26fbb7ff, 34234f0163d4052dc611034b4dd5d18971a973d8, 438544159fd6359527759d2a97dd227ae9f6c58c, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 10deeafc95d3d62507d1679707749db70954b0f8, 47bbdf898ed3bc2abae979e46ccaa7581b7b3dac, 46cba6391140d334aecbe764a0fc3341feb27ce9, b58dc3f74d95770724a0ad8770e681dfc83e1873, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, c7c8513c458dbeb4e5694c92dec6fd687656ef2d, 42f9f7efa463480e5168ff054a66f9c086bbf809, 25a232e58bd49fa2cbad86f13a8e935c0a703170, f1db1bd6e06acaa868f77270356b4be393105a58, 0270870289ea9e3449f658ad7bff80d1525e9937, e074eb52ce5cca7934b85080c090b16e82010320, 2764e60c1343f9ed870bd40deef2d2019acaf477, e34b44c4aefa9952f18aa625be9910adeec8b76b, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 34234f0163d4052dc611034b4dd5d18971a973d8, a0177a4b9570b49735fca52783757ab62a59bb35, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/fuselage@2.0.0-rc.0
  - @rocket.chat/icons@0.53.0-rc.0
  - @rocket.chat/css-in-js@0.34.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/ui-client@37.0.0-rc.0
  - @rocket.chat/ui-contexts@37.0.0-rc.0
  - @rocket.chat/styled@0.35.0-rc.0
  - @rocket.chat/fuselage-forms@3.0.0-rc.0
  - @rocket.chat/ui-avatar@33.0.0-rc.0
  - @rocket.chat/ui-media@2.0.0-rc.0
  - @rocket.chat/ui-video-conf@37.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.1-rc.0

  </details>

## 3.0.0

### Minor Changes

- ([#42818](https://github.com/RocketChat/Rocket.Chat/pull/42818)) Renders autocompletes, UiKit selects, room members, banned users, team channels and call member lists with the `Item` rows, and names the icons of user and room options for assistive technology

- ([#42832](https://github.com/RocketChat/Rocket.Chat/pull/42832)) Renders the room files, contact info channels and history, canned responses, Outlook events and ongoing calls lists with the `Item` rows, so they share the layout and states of the other lists

- ([#43215](https://github.com/RocketChat/Rocket.Chat/pull/43215)) Adds a noise cancellation choice to the microphone menus of native LiveKit calls: off, the browser's own filter (the default), or RNNoise running on the device to also remove typing and background noise. The workspace serves RNNoise itself, so clients never fetch it from a third party.

- ([#42443](https://github.com/RocketChat/Rocket.Chat/pull/42443)) Adds optional call features to LiveKit video conference calls:
  - A notice and a reminder tone when speaking while muted, a chime when someone joins a small call, and live voice activity on the microphone button, the members list and each tile
  - A video quality choice (Auto, 1080p, 720p, 360p, 180p) in the preflight and in-call camera menus
  - Spotlight and sidebar layouts, active-speaker detection, and shared screens featured on the stage
  - A "Connection info" panel with connection, bandwidth and per-participant stats
  - Reactions, raised hands, and requests to mute other participants

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, c637a035450ca2241bb04692f276921592e513f6, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, 2d3331be63dde3449245963c33444dcb15fa8869, f5e483d062fed3e13b07ffd200ba5f04a88a4370, 5e82e67eaa4c998870d3eb0597f485b30c244f02, 05bbcccf3779fe8df3c96c6d80c4ce0d56bf6e9c, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, a838cc5af0652f59d0ab30aa1a488abded0622b1, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 05e9b38a001919252360351f0bc3e46cc990a6ac, cd88334c72f7f2310706abc4d481a2712019e373, a39b03fe5c248079365162e31994e1dece63e7c2, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/fuselage@1.0.0
  - @rocket.chat/ui-contexts@36.0.0
  - @rocket.chat/ui-avatar@32.0.0
  - @rocket.chat/ui-client@36.0.0
  - @rocket.chat/fuselage-forms@2.0.0
  - @rocket.chat/fuselage-hooks@0.44.0
  - @rocket.chat/icons@0.52.0
  - @rocket.chat/ui-media@1.0.0
  - @rocket.chat/styled@0.34.2
  - @rocket.chat/ui-video-conf@36.0.0
  - @rocket.chat/css-in-js@0.33.3

  </details>

## 3.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies [5f3c7c2426a29a0f8237a1ec0d72192b2ef1f0a4]:</summary>
  - @rocket.chat/ui-avatar@32.0.0-rc.1
  - @rocket.chat/fuselage@1.0.0-rc.1
  - @rocket.chat/ui-client@36.0.0-rc.1
  - @rocket.chat/fuselage-forms@2.0.0-rc.1
  - @rocket.chat/ui-media@1.0.0-rc.1
  - @rocket.chat/ui-video-conf@36.0.0-rc.1
  - @rocket.chat/core-typings@9.0.0-rc.3

  </details>

## 3.0.0-rc.1

### Minor Changes

- ([#43215](https://github.com/RocketChat/Rocket.Chat/pull/43215)) Adds a noise cancellation choice to the microphone menus of native LiveKit calls: off, the browser's own filter (the default), or RNNoise running on the device to also remove typing and background noise. The workspace serves RNNoise itself, so clients never fetch it from a third party.

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.1

  </details>

## 3.0.0-rc.0

### Minor Changes

- ([#42818](https://github.com/RocketChat/Rocket.Chat/pull/42818)) Renders autocompletes, UiKit selects, room members, banned users, team channels and call member lists with the `Item` rows, and names the icons of user and room options for assistive technology

- ([#42832](https://github.com/RocketChat/Rocket.Chat/pull/42832)) Renders the room files, contact info channels and history, canned responses, Outlook events and ongoing calls lists with the `Item` rows, so they share the layout and states of the other lists

- ([#42443](https://github.com/RocketChat/Rocket.Chat/pull/42443)) Adds optional call features to LiveKit video conference calls:
  - A notice and a reminder tone when speaking while muted, a chime when someone joins a small call, and live voice activity on the microphone button, the members list and each tile
  - A video quality choice (Auto, 1080p, 720p, 360p, 180p) in the preflight and in-call camera menus
  - Spotlight and sidebar layouts, active-speaker detection, and shared screens featured on the stage
  - A "Connection info" panel with connection, bandwidth and per-participant stats
  - Reactions, raised hands, and requests to mute other participants

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 53bf8feb0c2075ee243d90c42ca2934098b93709, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, 5c7b25f68d677d8bdbde3ed4c56ad0bba60ce71d, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, a2e5dae08b252358c170e67f2f68cb373a2f93f7, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 766ac93fba3c991c79c9bfcb404f6ec7fd1e30f8, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, ad08045f56e3921e88ed021aa2945c9ba670e5f5, cea4d4428a0d86c6fc868542d4fb00a36ffaa27d, 7fbb5676fe0d2c034f4c52586ab858b3796e5dc6, 4c379a0d016fcf010bab86ddd94a22ff2401606e, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 05e9b38a001919252360351f0bc3e46cc990a6ac, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, 2184b09b0bdacdb0bced60dc054a818a92c98131, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, 0285f08c086dae6beb0f1365a85f522fb4818435, 6b86dffd3a05f65fff000bb697fbb40350664629, 5e6b6bd25ea82b9c884d49871870f71dc532a061, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, c637a035450ca2241bb04692f276921592e513f6, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, e1b509fbca35eba10e21e4aa3bc15c56f44a2845, c12e5836df7fc5a4c9ee7a760c6101cb0ee8474a, 2d3331be63dde3449245963c33444dcb15fa8869, f5e483d062fed3e13b07ffd200ba5f04a88a4370, 5e82e67eaa4c998870d3eb0597f485b30c244f02, 05bbcccf3779fe8df3c96c6d80c4ce0d56bf6e9c, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, 80dceecf12fd1216dc3fdb9a4f42e51afbf23a75, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, a838cc5af0652f59d0ab30aa1a488abded0622b1, 52fdf8ea1b17b08482cf8cb21156f1be7b80844c, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 87667dcb84de0ce97f4ace88c900801254fa6535, 05e9b38a001919252360351f0bc3e46cc990a6ac, cd88334c72f7f2310706abc4d481a2712019e373, a39b03fe5c248079365162e31994e1dece63e7c2, 982270a515cc061aafccb82a0605a36ce929d56c, 8fddbd4ebf2e4ac77a716b22a676077054506b7b, 5e7e4a8aa389be0d3d4ace0861c646069151674d, 5e7e4a8aa389be0d3d4ace0861c646069151674d]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/fuselage@1.0.0-rc.0
  - @rocket.chat/ui-contexts@36.0.0-rc.0
  - @rocket.chat/fuselage-forms@2.0.0-rc.0
  - @rocket.chat/fuselage-hooks@0.44.0-rc.0
  - @rocket.chat/ui-client@36.0.0-rc.0
  - @rocket.chat/icons@0.52.0-rc.0
  - @rocket.chat/ui-media@1.0.0-rc.0
  - @rocket.chat/styled@0.34.2-rc.0
  - @rocket.chat/ui-avatar@32.0.0-rc.0
  - @rocket.chat/ui-video-conf@36.0.0-rc.0
  - @rocket.chat/css-in-js@0.33.3-rc.0

  </details>

## 2.0.0

### Patch Changes

- <details><summary>Updated dependencies [eeca122b913518d2231f9d9568a10873705845ee, 639dcb1a2d2116eeb956c7dfc7890b48cbdf9782, 4be043d9356fd50d2e3e1b585008368f90e95505, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 6843a962e18a7c37986bc08e8a7cc9bbd8072b77, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525, e61b41d340e2722037de67551982fd70773d0617]:</summary>
  - @rocket.chat/ui-client@35.0.0
  - @rocket.chat/css-in-js@0.33.2
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/ui-video-conf@35.0.0
  - @rocket.chat/ui-avatar@31.0.0
  - @rocket.chat/ui-contexts@35.0.0

  </details>

## 2.0.0-rc.0

### Patch Changes

- <details><summary>Updated dependencies [eeca122b913518d2231f9d9568a10873705845ee, 639dcb1a2d2116eeb956c7dfc7890b48cbdf9782, 4be043d9356fd50d2e3e1b585008368f90e95505, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 6843a962e18a7c37986bc08e8a7cc9bbd8072b77, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 37faaa89ad1b4b721d6054e40a91327bd8140525, e61b41d340e2722037de67551982fd70773d0617]:</summary>
  - @rocket.chat/ui-client@35.0.0-rc.0
  - @rocket.chat/css-in-js@0.33.2-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/ui-contexts@35.0.0-rc.0
  - @rocket.chat/ui-avatar@31.0.0-rc.0
  - @rocket.chat/ui-video-conf@35.0.0-rc.0

  </details>
