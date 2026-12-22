# Change Log

## 0.34.0

### Minor Changes

- ([#43538](https://github.com/RocketChat/Rocket.Chat/pull/43538)) Ships only an ES module build. The CommonJS build and `dist/index.module.js` are gone: `dist/index.js` is now the ES module, and the package declares an `exports` map, so deep imports into `dist` no longer resolve. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later).

### Patch Changes

- <details><summary>Updated dependencies [be88a0ba4a3a72f9a606f054d5c2d051650140ee, 9971f492da4960edce747fa9feb07c7fc332dbac, be88a0ba4a3a72f9a606f054d5c2d051650140ee]:</summary>
  - @rocket.chat/css-supports@0.32.0
  - @rocket.chat/memo@0.32.0
  - @rocket.chat/stylis-logical-props-middleware@0.32.0

  </details>

## 0.34.0-rc.0

### Minor Changes

- ([#43538](https://github.com/RocketChat/Rocket.Chat/pull/43538)) Ships only an ES module build. The CommonJS build and `dist/index.module.js` are gone: `dist/index.js` is now the ES module, and the package declares an `exports` map, so deep imports into `dist` no longer resolve. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later).

### Patch Changes

- <details><summary>Updated dependencies [be88a0ba4a3a72f9a606f054d5c2d051650140ee, 9971f492da4960edce747fa9feb07c7fc332dbac, be88a0ba4a3a72f9a606f054d5c2d051650140ee]:</summary>
  - @rocket.chat/css-supports@0.32.0-rc.0
  - @rocket.chat/memo@0.32.0-rc.0
  - @rocket.chat/stylis-logical-props-middleware@0.32.0-rc.0

  </details>

## 0.33.3

### Patch Changes

- <details><summary>Updated dependencies [a9e0d93eb3c6e17476f5bf6081199a3ed8b253ec, a9e0d93eb3c6e17476f5bf6081199a3ed8b253ec, a9e0d93eb3c6e17476f5bf6081199a3ed8b253ec]:</summary>
  - @rocket.chat/memo@0.31.26
  - @rocket.chat/css-supports@0.31.27
  - @rocket.chat/stylis-logical-props-middleware@0.31.27

  </details>

## 0.33.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [a9e0d93eb3c6e17476f5bf6081199a3ed8b253ec, a9e0d93eb3c6e17476f5bf6081199a3ed8b253ec, a9e0d93eb3c6e17476f5bf6081199a3ed8b253ec]:</summary>
  - @rocket.chat/memo@0.31.26-rc.0
  - @rocket.chat/css-supports@0.31.27-rc.0
  - @rocket.chat/stylis-logical-props-middleware@0.31.27-rc.0

  </details>

## 0.33.2

### Patch Changes

- ([#41880](https://github.com/RocketChat/Rocket.Chat/pull/41880)) Moved `@rocket.chat/css-in-js` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.33.1 release. The exported API and its declarations are unchanged.

- <details><summary>Updated dependencies [131bbceaff27f5c3f0156fdb21a4b2a79129c851, 5e8a7cb1432e5078ca87360a4c0ae83a0f21dd7b]:</summary>
  - @rocket.chat/css-supports@0.31.26
  - @rocket.chat/stylis-logical-props-middleware@0.31.26

  </details>

## 0.33.2-rc.0

### Patch Changes

- ([#41880](https://github.com/RocketChat/Rocket.Chat/pull/41880)) Moved `@rocket.chat/css-in-js` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.33.1 release. The exported API and its declarations are unchanged.

- <details><summary>Updated dependencies [131bbceaff27f5c3f0156fdb21a4b2a79129c851, 5e8a7cb1432e5078ca87360a4c0ae83a0f21dd7b]:</summary>
  - @rocket.chat/css-supports@0.31.26-rc.0
  - @rocket.chat/stylis-logical-props-middleware@0.31.26-rc.0

  </details>

## 0.33.1

### Patch Changes

- [#2114](https://github.com/RocketChat/fuselage/pull/2114) [`9f17e22`](https://github.com/RocketChat/fuselage/commit/9f17e223eab2a6de551a2c1b453838e658797a8d) Thanks [@tassoevan](https://github.com/tassoevan)! - Bump `stylis` dependency from 4.3.6 to 4.4.0

## 0.33.0

### Minor Changes

- [#2072](https://github.com/RocketChat/fuselage/pull/2072) [`46e9cc3`](https://github.com/RocketChat/fuselage/commit/46e9cc36b03bcdd8668f6146dd6e326857416a39) Thanks [@tassoevan](https://github.com/tassoevan)! - feat: Remove unused UMD builds from all packages

### Patch Changes

- [#2060](https://github.com/RocketChat/fuselage/pull/2060) [`ee381bb`](https://github.com/RocketChat/fuselage/commit/ee381bb32982d0f4ed9ef26385b5016e0a2e4023) Thanks [@tassoevan](https://github.com/tassoevan)! - feat: Remove deprecations and keep documentation comments

## 0.32.0

### Minor Changes

- [#1933](https://github.com/RocketChat/fuselage/pull/1933) [`00052dc`](https://github.com/RocketChat/fuselage/commit/00052dc976bbe72664ec2d3b97f9ba2ba2d4f3c7) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(css-in-js): Allow passing a target `document` to rule attacher

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.31.0](https://github.com/RocketChat/fuselage/compare/v0.30.1...v0.31.0) (2021-12-28)

### Features

- New hooks for element size tracking ([#413](https://github.com/RocketChat/fuselage/issues/413)) ([8ca682c](https://github.com/RocketChat/fuselage/commit/8ca682c636d2e4813f7d346cb881513382be63cf))

# [0.30.0](https://github.com/RocketChat/fuselage/compare/v0.29.0...v0.30.0) (2021-10-06)

### Bug Fixes

- **jest:** Adjust jest and ts-jest dependencies ([#547](https://github.com/RocketChat/fuselage/issues/547)) ([91a4fa1](https://github.com/RocketChat/fuselage/commit/91a4fa1365394001afe1bd46480bda3bafed5505))

# [0.29.0](https://github.com/RocketChat/fuselage/compare/v0.28.0...v0.29.0) (2021-08-31)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.28.0](https://github.com/RocketChat/fuselage/compare/v0.27.0...v0.28.0) (2021-07-30)

### Features

- **onboarding-ui:** Administrator information form and Organization information form ([#489](https://github.com/RocketChat/fuselage/issues/489)) ([b289f68](https://github.com/RocketChat/fuselage/commit/b289f68676954b91c792d8d97680314178bf2c60))
- **onboarding-ui:** Common components ([#478](https://github.com/RocketChat/fuselage/issues/478)) ([d7511ab](https://github.com/RocketChat/fuselage/commit/d7511ab435bae8c35e02071832c9a615078a83d5))
- styled API; monorepo grooming ([#482](https://github.com/RocketChat/fuselage/issues/482)) ([1b6b70c](https://github.com/RocketChat/fuselage/commit/1b6b70cf67ec16927b1566adc2350295a8927223))

# [0.27.0](https://github.com/RocketChat/fuselage/compare/v0.26.0...v0.27.0) (2021-06-28)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.26.0](https://github.com/RocketChat/fuselage/compare/v0.25.0...v0.26.0) (2021-05-28)

**Note:** Version bump only for package @rocket.chat/css-in-js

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

### Features

- [@rocket](https://github.com/rocket).chat/memo ([#380](https://github.com/RocketChat/fuselage/issues/380)) ([2425c04](https://github.com/RocketChat/fuselage/commit/2425c045743ba1a4a5443a1d341e615363930ef6))

# [0.21.0](https://github.com/RocketChat/fuselage/compare/v0.20.3...v0.21.0) (2021-01-31)

### Bug Fixes

- TSConfig es5 target & es6 lib ([#378](https://github.com/RocketChat/fuselage/issues/378)) ([5802499](https://github.com/RocketChat/fuselage/commit/580249900584287203dad5e4da2acc1829759cbd))

### Features

- Built modules for design tokens ([#356](https://github.com/RocketChat/fuselage/issues/356)) ([f9c3449](https://github.com/RocketChat/fuselage/commit/f9c344953b8161a4385cab3a3dcc8b6a7210446f))

## [0.20.2](https://github.com/RocketChat/fuselage/compare/v0.20.1...v0.20.2) (2021-01-27)

### Bug Fixes

- TSConfig es5 target & es6 lib ([#378](https://github.com/RocketChat/fuselage/issues/378)) ([8d9aaa2](https://github.com/RocketChat/fuselage/commit/8d9aaa2d1f731b7621a55e264b7f46b3631e2dfa))

## [0.20.1](https://github.com/RocketChat/fuselage/compare/v0.20.0...v0.20.1) (2020-12-22)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.20.0](https://github.com/RocketChat/fuselage/compare/v0.19.0...v0.20.0) (2020-12-21)

### Features

- Update and expose logical properties plugin for Stylis ([#333](https://github.com/RocketChat/fuselage/issues/333)) ([3311ee9](https://github.com/RocketChat/fuselage/commit/3311ee9b3868267d19de14ddcbbe2dcf89739e1b))

# [0.19.0](https://github.com/RocketChat/fuselage/compare/v0.18.0...v0.19.0) (2020-11-28)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.18.0](https://github.com/RocketChat/fuselage/compare/v0.17.3...v0.18.0) (2020-11-16)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.17.2](https://github.com/RocketChat/fuselage/compare/v0.17.1...v0.17.2) (2020-10-28)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.17.1](https://github.com/RocketChat/fuselage/compare/v0.17.0...v0.17.1) (2020-10-26)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.17.0](https://github.com/RocketChat/fuselage/compare/v0.16.0...v0.17.0) (2020-10-25)

### Bug Fixes

- Use dir attribute from documentElement ([#304](https://github.com/RocketChat/fuselage/issues/304)) ([f574b8c](https://github.com/RocketChat/fuselage/commit/f574b8c6b2ad09ad5fafa696ad539297bd782758))

# [0.16.0](https://github.com/RocketChat/fuselage/compare/v0.15.1...v0.16.0) (2020-09-30)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.15.1](https://github.com/RocketChat/fuselage/compare/v0.15.0...v0.15.1) (2020-09-22)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.15.0](https://github.com/RocketChat/fuselage/compare/v0.14.1...v0.15.0) (2020-09-17)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.14.1](https://github.com/RocketChat/fuselage/compare/v0.14.0...v0.14.1) (2020-08-22)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.14.0](https://github.com/RocketChat/fuselage/compare/v0.13.2...v0.14.0) (2020-08-18)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.13.1](https://github.com/RocketChat/fuselage/compare/v0.13.0...v0.13.1) (2020-07-17)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.13.0](https://github.com/RocketChat/fuselage/compare/v0.12.0...v0.13.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.12.0](https://github.com/RocketChat/fuselage/compare/v0.11.0...v0.12.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.11.0](https://github.com/RocketChat/fuselage/compare/v0.10.0...v0.11.0) (2020-07-11)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.10.0](https://github.com/RocketChat/fuselage/compare/v0.9.0...v0.10.0) (2020-06-20)

### Bug Fixes

- css`` tagged template strings ([#241](https://github.com/RocketChat/fuselage/issues/241)) ([3b655a4](https://github.com/RocketChat/fuselage/commit/3b655a4))

### Features

- MP3 encoder ([#235](https://github.com/RocketChat/fuselage/issues/235)) ([a85eb1a](https://github.com/RocketChat/fuselage/commit/a85eb1a))

### Performance Improvements

- Generated classNames from props ([#230](https://github.com/RocketChat/fuselage/issues/230)) ([8df14cb](https://github.com/RocketChat/fuselage/commit/8df14cb))

# [0.9.0](https://github.com/RocketChat/fuselage/compare/v0.8.0...v0.9.0) (2020-05-21)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.8.0](https://github.com/RocketChat/fuselage/compare/v0.7.1...v0.8.0) (2020-04-22)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.7.1](https://github.com/RocketChat/fuselage/compare/v0.7.0...v0.7.1) (2020-04-01)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.7.0](https://github.com/RocketChat/fuselage/compare/v0.6.2...v0.7.0) (2020-04-01)

### Features

- Custom prop types and more props to Box ([#181](https://github.com/RocketChat/fuselage/issues/181)) ([119e815](https://github.com/RocketChat/fuselage/commit/119e815ac9a0b85c1649c53bab62390b25aae4b3))

## [0.6.2](https://github.com/RocketChat/fuselage/compare/v0.6.1...v0.6.2) (2020-03-31)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.6.1](https://github.com/RocketChat/fuselage/compare/v0.6.0...v0.6.1) (2020-03-24)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.6.0](https://github.com/RocketChat/fuselage/compare/v0.5.0...v0.6.0) (2020-03-20)

**Note:** Version bump only for package @rocket.chat/css-in-js

# [0.5.0](https://github.com/RocketChat/fuselage/compare/v0.4.1...v0.5.0) (2020-03-20)

**Note:** Version bump only for package @rocket.chat/css-in-js

## [0.4.1](https://github.com/RocketChat/fuselage/compare/v0.4.0...v0.4.1) (2020-03-16)

### Bug Fixes

- Build [@rocket](https://github.com/rocket).chat/css-in-js as ES module ([#166](https://github.com/RocketChat/fuselage/issues/166)) ([910c85c](https://github.com/RocketChat/fuselage/commit/910c85c9ca7a65b8dc53e9d137cdc7b3f17e3410))

# [0.4.0](https://github.com/RocketChat/fuselage/compare/v0.3.0...v0.4.0) (2020-03-10)

**Note:** Version bump only for package @rocket.chat/css-in-js
