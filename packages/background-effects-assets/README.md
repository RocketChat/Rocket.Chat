# @rocket.chat/background-effects-assets

The segmentation model and the preset pictures the workspace serves for background effects in native video calls.

## Licensing

- `dist/selfie_segmenter.tflite` is the MediaPipe Selfie Segmenter model, Copyright Google LLC, licensed under the
  Apache License, Version 2.0. It is not in the repository: the build downloads it and checks it against a pinned
  SHA-256. It is distributed unmodified.
- Everything else, including the pictures in `presets/`, which were made for Rocket.Chat, is under the license in the
  `LICENSE` file at the root of the repository.

The Apache License text is in [`apps/meteor/licenses/Apache-2.0.txt`](../../apps/meteor/licenses/Apache-2.0.txt), and the
notices for every third-party component of background effects are in
[`apps/meteor/licenses/THIRD-PARTY-LICENSES.md`](../../apps/meteor/licenses/THIRD-PARTY-LICENSES.md).
