# Change Log

## 0.32.0

### Minor Changes

- ([#43512](https://github.com/RocketChat/Rocket.Chat/pull/43512)) Ships a single Web Worker script. `dist/index.js` is now a self-contained script loaded with `new Worker()`, and the ES module build in `dist/index.mjs` is gone.

## 0.32.0-rc.0

### Minor Changes

- ([#43512](https://github.com/RocketChat/Rocket.Chat/pull/43512)) Ships a single Web Worker script. `dist/index.js` is now a self-contained script loaded with `new Worker()`, and the ES module build in `dist/index.mjs` is gone.

## 0.31.27

### Patch Changes

- ([#42340](https://github.com/RocketChat/Rocket.Chat/pull/42340)) Fixes latent bugs in encoder code paths that are currently disabled (ReplayGain analysis hanging on sample windows that are not a multiple of 8, and small-spectrum truncation sorting the wrong range lexically), and reduces per-frame allocations and per-chunk copying in the worker. The encoded MP3 output is unchanged.

## 0.31.27-rc.0

### Patch Changes

- ([#42340](https://github.com/RocketChat/Rocket.Chat/pull/42340)) Fixes latent bugs in encoder code paths that are currently disabled (ReplayGain analysis hanging on sample windows that are not a multiple of 8, and small-spectrum truncation sorting the wrong range lexically), and reduces per-frame allocations and per-chunk copying in the worker. The encoded MP3 output is unchanged.

## 0.31.26

### Patch Changes

- [#1481](https://github.com/RocketChat/fuselage/pull/1481) [`8084488`](https://github.com/RocketChat/fuselage/commit/80844881787fb8c5679ac5bcd18e43ddc23a8673) Thanks [@tassoevan](https://github.com/tassoevan)! - Suppressed assertions at the LAME encoding due to unknown `NaN` values

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.31.0](https://github.com/RocketChat/fuselage/compare/v0.30.1...v0.31.0) (2021-12-28)

### Features

- New hooks for element size tracking ([#413](https://github.com/RocketChat/fuselage/issues/413)) ([8ca682c](https://github.com/RocketChat/fuselage/commit/8ca682c636d2e4813f7d346cb881513382be63cf))

# [0.30.0](https://github.com/RocketChat/fuselage/compare/v0.29.0...v0.30.0) (2021-10-06)

### Bug Fixes

- **jest:** Adjust jest and ts-jest dependencies ([#547](https://github.com/RocketChat/fuselage/issues/547)) ([91a4fa1](https://github.com/RocketChat/fuselage/commit/91a4fa1365394001afe1bd46480bda3bafed5505))

# [0.29.0](https://github.com/RocketChat/fuselage/compare/v0.28.0...v0.29.0) (2021-08-31)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.28.0](https://github.com/RocketChat/fuselage/compare/v0.27.0...v0.28.0) (2021-07-30)

### Features

- **onboarding-ui:** Administrator information form and Organization information form ([#489](https://github.com/RocketChat/fuselage/issues/489)) ([b289f68](https://github.com/RocketChat/fuselage/commit/b289f68676954b91c792d8d97680314178bf2c60))
- styled API; monorepo grooming ([#482](https://github.com/RocketChat/fuselage/issues/482)) ([1b6b70c](https://github.com/RocketChat/fuselage/commit/1b6b70cf67ec16927b1566adc2350295a8927223))

# [0.27.0](https://github.com/RocketChat/fuselage/compare/v0.26.0...v0.27.0) (2021-06-28)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.26.0](https://github.com/RocketChat/fuselage/compare/v0.25.0...v0.26.0) (2021-05-28)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.25.0](https://github.com/RocketChat/fuselage/compare/v0.24.0...v0.25.0) (2021-05-19)

### Features

- [@rocket](https://github.com/rocket).chat/message-parser ([#443](https://github.com/RocketChat/fuselage/issues/443)) ([4722cdf](https://github.com/RocketChat/fuselage/commit/4722cdff46f5987f335d989be59649c7652bb12a))

# [0.24.0](https://github.com/RocketChat/fuselage/compare/v0.23.0...v0.24.0) (2021-04-28)

### Features

- [@rocket](https://github.com/rocket).chat/string-helpers ([#431](https://github.com/RocketChat/fuselage/issues/431)) ([2509d6a](https://github.com/RocketChat/fuselage/commit/2509d6acdbe5ec8b216e8d4430373797c5f5dfe2))

# [0.23.0](https://github.com/RocketChat/fuselage/compare/v0.22.0...v0.23.0) (2021-04-01)

### Bug Fixes

- **npm:** Wrong paths in "files" field of package.json ([6d3c811](https://github.com/RocketChat/fuselage/commit/6d3c811f6fd747de7f47aff145902d88476272ee))

# [0.22.0](https://github.com/RocketChat/fuselage/compare/v0.21.0...v0.22.0) (2021-02-26)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.21.0](https://github.com/RocketChat/fuselage/compare/v0.20.3...v0.21.0) (2021-01-31)

### Features

- Built modules for design tokens ([#356](https://github.com/RocketChat/fuselage/issues/356)) ([f9c3449](https://github.com/RocketChat/fuselage/commit/f9c344953b8161a4385cab3a3dcc8b6a7210446f))

## [0.20.1](https://github.com/RocketChat/fuselage/compare/v0.20.0...v0.20.1) (2020-12-22)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.20.0](https://github.com/RocketChat/fuselage/compare/v0.19.0...v0.20.0) (2020-12-21)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.19.0](https://github.com/RocketChat/fuselage/compare/v0.18.0...v0.19.0) (2020-11-28)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.18.0](https://github.com/RocketChat/fuselage/compare/v0.17.3...v0.18.0) (2020-11-16)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

## [0.17.2](https://github.com/RocketChat/fuselage/compare/v0.17.1...v0.17.2) (2020-10-28)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

## [0.17.1](https://github.com/RocketChat/fuselage/compare/v0.17.0...v0.17.1) (2020-10-26)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.17.0](https://github.com/RocketChat/fuselage/compare/v0.16.0...v0.17.0) (2020-10-25)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.16.0](https://github.com/RocketChat/fuselage/compare/v0.15.1...v0.16.0) (2020-09-30)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

## [0.15.1](https://github.com/RocketChat/fuselage/compare/v0.15.0...v0.15.1) (2020-09-22)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.15.0](https://github.com/RocketChat/fuselage/compare/v0.14.1...v0.15.0) (2020-09-17)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

## [0.14.1](https://github.com/RocketChat/fuselage/compare/v0.14.0...v0.14.1) (2020-08-22)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.14.0](https://github.com/RocketChat/fuselage/compare/v0.13.2...v0.14.0) (2020-08-18)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

## [0.13.1](https://github.com/RocketChat/fuselage/compare/v0.13.0...v0.13.1) (2020-07-17)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.13.0](https://github.com/RocketChat/fuselage/compare/v0.12.0...v0.13.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.12.0](https://github.com/RocketChat/fuselage/compare/v0.11.0...v0.12.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.11.0](https://github.com/RocketChat/fuselage/compare/v0.10.0...v0.11.0) (2020-07-11)

**Note:** Version bump only for package @rocket.chat/mp3-encoder

# [0.10.0](https://github.com/RocketChat/fuselage/compare/v0.9.0...v0.10.0) (2020-06-20)

### Bug Fixes

- lamejs problematic usage ([#239](https://github.com/RocketChat/fuselage/issues/239)) ([eb12eb4](https://github.com/RocketChat/fuselage/commit/eb12eb4))

### Features

- MP3 encoder ([#235](https://github.com/RocketChat/fuselage/issues/235)) ([a85eb1a](https://github.com/RocketChat/fuselage/commit/a85eb1a))
