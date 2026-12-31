# Change Log

## 0.34.0-rc.0

### Minor Changes

- ([#43698](https://github.com/RocketChat/Rocket.Chat/pull/43698)) Ships only an ES module build. The `dist/cjs` and `dist/esm` builds are replaced by a single one in `dist`, and the package now declares an `exports` map that still exposes the generated `dist/logo.svg` and `dist/logo.png`. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later).

### Patch Changes

- <details><summary>Updated dependencies [704b6bbb90ede761db95da99cb2fd56a918dc24d, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 6501c358db3a075e7f373cab068b2ff9216b619e, c585f41e3bfabc3f99a22814e41567487e6e0ec7, c585f41e3bfabc3f99a22814e41567487e6e0ec7, 7e088e1ee369bc2d755f330fe374013a08ce56d5]:</summary>
  - @rocket.chat/fuselage-tokens@0.38.0-rc.0

  </details>

## 0.33.4

### Patch Changes

- <details><summary>Updated dependencies [fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, be88a0ba4a3a72f9a606f054d5c2d051650140ee]:</summary>
  - @rocket.chat/fuselage-tokens@0.37.0
  - @rocket.chat/styled@0.35.0

  </details>

## 0.33.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [fb1d4217d8c56957fe49310308f95b8a2cd6c926, 25a57072d42d76566eb34d086c3ae09060d09e86, be88a0ba4a3a72f9a606f054d5c2d051650140ee]:</summary>
  - @rocket.chat/fuselage-tokens@0.37.0-rc.0
  - @rocket.chat/styled@0.35.0-rc.0

  </details>

## 0.33.3

### Patch Changes

- ([#42512](https://github.com/RocketChat/Rocket.Chat/pull/42512)) Moved `@rocket.chat/logo` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.33.2 release. The exported components keep the same API.

- ([#42512](https://github.com/RocketChat/Rocket.Chat/pull/42512)) The CommonJS build no longer ships a duplicate copy of the type declarations, leaving `dist/esm` as the single source of types, where `types` already pointed.

- ([#42512](https://github.com/RocketChat/Rocket.Chat/pull/42512)) Declared `@rocket.chat/fuselage-tokens` as a dependency. Both logo components load its colors at runtime, but it was only a devDependency, so installing `@rocket.chat/logo` on its own failed to resolve it.

- <details><summary>Updated dependencies [ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, cd88334c72f7f2310706abc4d481a2712019e373]:</summary>
  - @rocket.chat/fuselage-tokens@0.36.0
  - @rocket.chat/styled@0.34.2

  </details>

## 0.33.3-rc.0

### Patch Changes

- ([#42512](https://github.com/RocketChat/Rocket.Chat/pull/42512)) Moved `@rocket.chat/logo` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.33.2 release. The exported components keep the same API.

- ([#42512](https://github.com/RocketChat/Rocket.Chat/pull/42512)) The CommonJS build no longer ships a duplicate copy of the type declarations, leaving `dist/esm` as the single source of types, where `types` already pointed.

- ([#42512](https://github.com/RocketChat/Rocket.Chat/pull/42512)) Declared `@rocket.chat/fuselage-tokens` as a dependency. Both logo components load its colors at runtime, but it was only a devDependency, so installing `@rocket.chat/logo` on its own failed to resolve it.

- <details><summary>Updated dependencies [ec381cf4a88002601fd2b83b7eed734a2e8165b6, 25fd477c2c38f71e9a16b7e2896d39efd43bfc61, ec381cf4a88002601fd2b83b7eed734a2e8165b6, cd88334c72f7f2310706abc4d481a2712019e373]:</summary>
  - @rocket.chat/fuselage-tokens@0.36.0-rc.0
  - @rocket.chat/styled@0.34.2-rc.0

  </details>

## 0.33.2

### Patch Changes

- [#2148](https://github.com/RocketChat/fuselage/pull/2148) [`0d8e038`](https://github.com/RocketChat/fuselage/commit/0d8e038801972ec29ad2fb1d26da088af05b7b23) Thanks [@tassoevan](https://github.com/tassoevan)! - feat(fuselage-tokens)!: Rework the token build and its output formats

## 0.33.1

### Patch Changes

- [#2060](https://github.com/RocketChat/fuselage/pull/2060) [`ee381bb`](https://github.com/RocketChat/fuselage/commit/ee381bb32982d0f4ed9ef26385b5016e0a2e4023) Thanks [@tassoevan](https://github.com/tassoevan)! - feat: Remove deprecations and keep documentation comments

- Updated dependencies [[`ee381bb`](https://github.com/RocketChat/fuselage/commit/ee381bb32982d0f4ed9ef26385b5016e0a2e4023)]:
  - @rocket.chat/styled@0.34.1

## 0.33.0

### Minor Changes

- [#1999](https://github.com/RocketChat/fuselage/pull/1999) [`6e37f9d`](https://github.com/RocketChat/fuselage/commit/6e37f9d2fee4c9ebeb8ea2c1601bbd4c89905859) Thanks [@tassoevan](https://github.com/tassoevan)! - feat!: Upgrade to React 19

### Patch Changes

- Updated dependencies [[`6e37f9d`](https://github.com/RocketChat/fuselage/commit/6e37f9d2fee4c9ebeb8ea2c1601bbd4c89905859)]:
  - @rocket.chat/styled@0.34.0

## 0.32.5

### Patch Changes

- Updated dependencies [[`09ef890`](https://github.com/RocketChat/fuselage/commit/09ef89014ffe9e42f74f5cde6f1442b2f4088438)]:
  - @rocket.chat/styled@0.33.0

## 0.32.4

### Patch Changes

- Updated dependencies [[`1179d3f`](https://github.com/RocketChat/fuselage/commit/1179d3f3fb954f00741fd99ddd979b00f39c937e)]:
  - @rocket.chat/fuselage-hooks@0.39.0

## 0.32.3

### Patch Changes

- Updated dependencies [[`b02bbea`](https://github.com/RocketChat/fuselage/commit/b02bbea768e265fdfe7a9340536f016543ad7bed)]:
  - @rocket.chat/fuselage-hooks@0.38.0

## 0.32.2

### Patch Changes

- Updated dependencies [[`b9d4f2c`](https://github.com/RocketChat/fuselage/commit/b9d4f2c1b578293c3c28e4ff6a905af60abfe9ab)]:
  - @rocket.chat/fuselage-hooks@0.37.0

## 0.32.1

### Patch Changes

- Updated dependencies [[`2a877ef`](https://github.com/RocketChat/fuselage/commit/2a877eff8996f7443df62d63039639212708cd1d)]:
  - @rocket.chat/fuselage-hooks@0.36.0

## 0.32.0

### Minor Changes

- [#1514](https://github.com/RocketChat/fuselage/pull/1514) [`c4d8300`](https://github.com/RocketChat/fuselage/commit/c4d8300a651a25b92450b8830c5028b4fcf8f4a1) Thanks [@tassoevan](https://github.com/tassoevan)! - feat: Raise minimum supported React version to 18

### Patch Changes

- Updated dependencies [[`1695629`](https://github.com/RocketChat/fuselage/commit/1695629a9a9600159f7a6ca8d5f92ab7c8c76008), [`c4d8300`](https://github.com/RocketChat/fuselage/commit/c4d8300a651a25b92450b8830c5028b4fcf8f4a1)]:
  - @rocket.chat/styled@0.32.0
  - @rocket.chat/fuselage-hooks@0.35.0

## 0.31.32

### Patch Changes

- Updated dependencies [[`1dc6c86`](https://github.com/RocketChat/fuselage/commit/1dc6c86df827a44a8c0ac4cc7f239b2507ecd33d)]:
  - @rocket.chat/fuselage-hooks@0.34.1

## 0.31.31

### Patch Changes

- Updated dependencies [[`4910d29`](https://github.com/RocketChat/fuselage/commit/4910d294defc1effc0b857f44138498a73013877)]:
  - @rocket.chat/fuselage-hooks@0.34.0

## 0.31.30

### Patch Changes

- Updated dependencies [[`35155404b`](https://github.com/RocketChat/fuselage/commit/35155404baeb1e44aa1e4d767f431204d3ab2b53)]:
  - @rocket.chat/fuselage-hooks@0.33.1

## 0.31.29

### Patch Changes

- Updated dependencies [[`9be609744`](https://github.com/RocketChat/fuselage/commit/9be609744856f49b8971fb7aa45316ec7fd2463f)]:
  - @rocket.chat/fuselage-hooks@0.33.0

## 0.31.28

### Patch Changes

- [#1128](https://github.com/RocketChat/fuselage/pull/1128) [`6db5cb214`](https://github.com/RocketChat/fuselage/commit/6db5cb2141bf42c9622c5846701e5b26392a1ada) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(fuselage, fuselage-tokens): Update primitive tokens

- Updated dependencies []:
  - @rocket.chat/fuselage-hooks@0.32.1

## 0.31.27

### Patch Changes

- [`a97c7f086`](https://github.com/RocketChat/fuselage/commit/a97c7f08633e6e36a39c8933b530f9acacb83af0) Thanks [@dougfabris](https://github.com/dougfabris)! - chore: resolve-workspace-deps to publish pkg versions

- Updated dependencies [[`a97c7f086`](https://github.com/RocketChat/fuselage/commit/a97c7f08633e6e36a39c8933b530f9acacb83af0)]:
  - @rocket.chat/fuselage-hooks@0.32.1

## 0.31.26

### Patch Changes

- Updated dependencies [[`a04f9089d`](https://github.com/RocketChat/fuselage/commit/a04f9089d19ba32d2b2e80738d2d5f4dac0d3e0c), [`a04f9089d`](https://github.com/RocketChat/fuselage/commit/a04f9089d19ba32d2b2e80738d2d5f4dac0d3e0c)]:
  - @rocket.chat/fuselage-hooks@0.32.0

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.31.0](https://github.com/RocketChat/fuselage/compare/v0.30.1...v0.31.0) (2021-12-28)

### Features

- New hooks for element size tracking ([#413](https://github.com/RocketChat/fuselage/issues/413)) ([8ca682c](https://github.com/RocketChat/fuselage/commit/8ca682c636d2e4813f7d346cb881513382be63cf))
- **onboarding-ui:** add new background layer with new brand redesign ([#554](https://github.com/RocketChat/fuselage/issues/554)) ([6df6e74](https://github.com/RocketChat/fuselage/commit/6df6e74045183d59deee6db73ae19e59ae1a1482))

# [0.30.0](https://github.com/RocketChat/fuselage/compare/v0.29.0...v0.30.0) (2021-10-06)

### Features

- **logo:** Rocket.Chat logo package ([#535](https://github.com/RocketChat/fuselage/issues/535)) ([94522e6](https://github.com/RocketChat/fuselage/commit/94522e6b74d02f88f56e9ac898ca26b9d1e42fbd))
