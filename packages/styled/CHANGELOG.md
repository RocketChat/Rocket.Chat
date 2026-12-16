# Change Log

## 0.35.0

### Minor Changes

- ([#43538](https://github.com/RocketChat/Rocket.Chat/pull/43538)) Ships only an ES module build. The CommonJS build and `dist/index.module.js` are gone: `dist/index.js` is now the ES module, and the package declares an `exports` map, so deep imports into `dist` no longer resolve. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later), and read the `styled` function from `require('@rocket.chat/styled').default`.

### Patch Changes

- <details><summary>Updated dependencies [be88a0ba4a3a72f9a606f054d5c2d051650140ee]:</summary>
  - @rocket.chat/css-in-js@0.34.0

  </details>

## 0.35.0-rc.0

### Minor Changes

- ([#43538](https://github.com/RocketChat/Rocket.Chat/pull/43538)) Ships only an ES module build. The CommonJS build and `dist/index.module.js` are gone: `dist/index.js` is now the ES module, and the package declares an `exports` map, so deep imports into `dist` no longer resolve. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later), and read the `styled` function from `require('@rocket.chat/styled').default`.

### Patch Changes

- <details><summary>Updated dependencies [be88a0ba4a3a72f9a606f054d5c2d051650140ee]:</summary>
  - @rocket.chat/css-in-js@0.34.0-rc.0

  </details>

## 0.34.2

### Patch Changes

- ([#42732](https://github.com/RocketChat/Rocket.Chat/pull/42732)) Moved `@rocket.chat/styled` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.34.1 release. The exported API is unchanged.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/css-in-js@0.33.3

  </details>

## 0.34.2-rc.0

### Patch Changes

- ([#42732](https://github.com/RocketChat/Rocket.Chat/pull/42732)) Moved `@rocket.chat/styled` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.34.1 release. The exported API is unchanged.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/css-in-js@0.33.3-rc.0

  </details>

## 0.34.1

### Patch Changes

- [#2060](https://github.com/RocketChat/fuselage/pull/2060) [`ee381bb`](https://github.com/RocketChat/fuselage/commit/ee381bb32982d0f4ed9ef26385b5016e0a2e4023) Thanks [@tassoevan](https://github.com/tassoevan)! - feat: Remove deprecations and keep documentation comments

- Updated dependencies [[`ee381bb`](https://github.com/RocketChat/fuselage/commit/ee381bb32982d0f4ed9ef26385b5016e0a2e4023), [`46e9cc3`](https://github.com/RocketChat/fuselage/commit/46e9cc36b03bcdd8668f6146dd6e326857416a39)]:
  - @rocket.chat/css-in-js@0.33.0

## 0.34.0

### Minor Changes

- [#1999](https://github.com/RocketChat/fuselage/pull/1999) [`6e37f9d`](https://github.com/RocketChat/fuselage/commit/6e37f9d2fee4c9ebeb8ea2c1601bbd4c89905859) Thanks [@tassoevan](https://github.com/tassoevan)! - feat!: Upgrade to React 19

## 0.33.0

### Minor Changes

- [#1948](https://github.com/RocketChat/fuselage/pull/1948) [`09ef890`](https://github.com/RocketChat/fuselage/commit/09ef89014ffe9e42f74f5cde6f1442b2f4088438) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(styled): Implement `OwnerDocument` context and update `document` references

## 0.32.1

### Patch Changes

- Updated dependencies [[`00052dc`](https://github.com/RocketChat/fuselage/commit/00052dc976bbe72664ec2d3b97f9ba2ba2d4f3c7)]:
  - @rocket.chat/css-in-js@0.32.0

## 0.32.0

### Minor Changes

- [#1559](https://github.com/RocketChat/fuselage/pull/1559) [`1695629`](https://github.com/RocketChat/fuselage/commit/1695629a9a9600159f7a6ca8d5f92ab7c8c76008) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat: replace `useLayoutEffect` in favor of `useInsertionEffect`

- [#1514](https://github.com/RocketChat/fuselage/pull/1514) [`c4d8300`](https://github.com/RocketChat/fuselage/commit/c4d8300a651a25b92450b8830c5028b4fcf8f4a1) Thanks [@tassoevan](https://github.com/tassoevan)! - feat: Raise minimum supported React version to 18

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.31.0](https://github.com/RocketChat/fuselage/compare/v0.30.1...v0.31.0) (2021-12-28)

### Features

- New hooks for element size tracking ([#413](https://github.com/RocketChat/fuselage/issues/413)) ([8ca682c](https://github.com/RocketChat/fuselage/commit/8ca682c636d2e4813f7d346cb881513382be63cf))

# [0.30.0](https://github.com/RocketChat/fuselage/compare/v0.29.0...v0.30.0) (2021-10-06)

### Bug Fixes

- **jest:** Adjust jest and ts-jest dependencies ([#547](https://github.com/RocketChat/fuselage/issues/547)) ([91a4fa1](https://github.com/RocketChat/fuselage/commit/91a4fa1365394001afe1bd46480bda3bafed5505))

# [0.29.0](https://github.com/RocketChat/fuselage/compare/v0.28.0...v0.29.0) (2021-08-31)

**Note:** Version bump only for package @rocket.chat/styled

# [0.28.0](https://github.com/RocketChat/fuselage/compare/v0.27.0...v0.28.0) (2021-07-30)

### Features

- **onboarding-ui:** Administrator information form and Organization information form ([#489](https://github.com/RocketChat/fuselage/issues/489)) ([b289f68](https://github.com/RocketChat/fuselage/commit/b289f68676954b91c792d8d97680314178bf2c60))
- styled API; monorepo grooming ([#482](https://github.com/RocketChat/fuselage/issues/482)) ([1b6b70c](https://github.com/RocketChat/fuselage/commit/1b6b70cf67ec16927b1566adc2350295a8927223))
