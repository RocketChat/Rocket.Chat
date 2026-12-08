# Third-Party Licenses

This document contains the licenses for third-party software and assets included in or distributed with this project.

## Fonts

### Noto Sans Fonts

- **Project**: Noto Sans (variable fonts, multiple scripts)
- **Source**: https://github.com/google/fonts/tree/main/ofl
- **License**: SIL Open Font License 1.1
- **Copyright**: The Noto Project Authors; Adobe (Noto Sans JP, KR, SC, TC, HK)

| Font | Copyright | License file |
|------|-----------|--------------|
| Noto Sans | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic) | [NotoSans-OFL.txt](./NotoSans-OFL.txt) |
| Noto Sans Arabic | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/arabic) | [NotoSansArabic-OFL.txt](./NotoSansArabic-OFL.txt) |
| Noto Sans Bengali | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/bengali) | [NotoSansBengali-OFL.txt](./NotoSansBengali-OFL.txt) |
| Noto Sans Devanagari | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/devanagari) | [NotoSansDevanagari-OFL.txt](./NotoSansDevanagari-OFL.txt) |
| Noto Sans Georgian | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/georgian) | [NotoSansGeorgian-OFL.txt](./NotoSansGeorgian-OFL.txt) |
| Noto Sans Hebrew | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/hebrew) | [NotoSansHebrew-OFL.txt](./NotoSansHebrew-OFL.txt) |
| Noto Sans HK | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' | [NotoSansHK-OFL.txt](./NotoSansHK-OFL.txt) |
| Noto Sans JP | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' | [NotoSansJP-OFL.txt](./NotoSansJP-OFL.txt) |
| Noto Sans KR | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' | [NotoSansKR-OFL.txt](./NotoSansKR-OFL.txt) |
| Noto Sans Lao | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/lao) | [NotoSansLao-OFL.txt](./NotoSansLao-OFL.txt) |
| Noto Sans SC | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' | [NotoSansSC-OFL.txt](./NotoSansSC-OFL.txt) |
| Noto Sans Sinhala | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/sinhala) | [NotoSansSinhala-OFL.txt](./NotoSansSinhala-OFL.txt) |
| Noto Sans Tamil | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/tamil) | [NotoSansTamil-OFL.txt](./NotoSansTamil-OFL.txt) |
| Noto Sans TC | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' | [NotoSansTC-OFL.txt](./NotoSansTC-OFL.txt) |
| Noto Sans Thai | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/thai) | [NotoSansThai-OFL.txt](./NotoSansThai-OFL.txt) |

The Noto Sans font files are used for PDF export and are licensed under the SIL Open Font License 1.1. The full license text for each variant can be found in the `licenses` folder (e.g. `NotoSans-OFL.txt`, `NotoSansHebrew-OFL.txt`) and at https://scripts.sil.org/OFL

#### License Summary

The SIL Open Font License allows the fonts to be used, studied, modified and redistributed freely as long as they are not sold by themselves. The fonts can be bundled, embedded, redistributed and/or sold with any software provided that any reserved names are not used by derivative works.

## Background effects

Background effects in native video calls use the third-party components below. Each is licensed under the Apache License, Version 2.0; the full text is in [Apache-2.0.txt](./Apache-2.0.txt). That license applies to these components only. It does not change the license of Rocket.Chat itself, which is stated in the `LICENSE` file at the root of the repository.

| Component | Files | Copyright | Source |
|-----------|-------|-----------|--------|
| MediaPipe Tasks Vision runtime (`@mediapipe/tasks-vision`) | `vision_wasm_internal.js`, `vision_wasm_internal.wasm`, `vision_wasm_nosimd_internal.js`, `vision_wasm_nosimd_internal.wasm`, served to clients unmodified | Copyright The MediaPipe Authors | https://github.com/google-ai-edge/mediapipe |
| MediaPipe Selfie Segmenter model | `selfie_segmenter.tflite` (float16, version 1), served to clients unmodified | Copyright Google LLC | https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter |
| LiveKit track processors (`@livekit/track-processors`) | Included in the web client, modified by Rocket.Chat | Copyright 2023 LiveKit, Inc. | https://github.com/livekit/track-processors-js |

The version of each npm package is the one pinned in `yarn.lock`.

### Attribution notices

The source repository of `@livekit/track-processors` has a `NOTICE` file, which reads:

> Copyright 2023 LiveKit, Inc.
>
> Licensed under the Apache License, Version 2.0 (the "License");
> you may not use this file except in compliance with the License.
> You may obtain a copy of the License at
>
>    http://www.apache.org/licenses/LICENSE-2.0
>
> Unless required by applicable law or agreed to in writing, software
> distributed under the License is distributed on an "AS IS" BASIS,
> WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
> See the License for the specific language governing permissions and
> limitations under the License.

MediaPipe and the Selfie Segmenter model are distributed without a `NOTICE` file.

### Modifications

Rocket.Chat changed `@livekit/track-processors`, in the sources and their copies in `dist/`:

- the temporal mask shader (`src/webgl/shader-programs/temporalMaskShader.ts`) also treats a large change in the mask itself as movement;
- the background transformer (`src/transformers/BackgroundTransformer.ts`) fails to start when its background picture does not load, instead of logging the error and passing frames through.

The changes are the patch file for the package under `.yarn/patches/` in the repository.
