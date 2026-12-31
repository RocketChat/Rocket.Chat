# Change Log

## 0.38.0-rc.0

### Minor Changes

- ([#44184](https://github.com/RocketChat/Rocket.Chat/pull/44184)) Adds the `button-background-secondary-translucent` color, the secondary button background at 70% opacity, in the light, dark and high-contrast themes. Fuselage writes it as the theme key `rcx-button-background-secondary-translucent`.

- ([#43985](https://github.com/RocketChat/Rocket.Chat/pull/43985)) Adds the button colors of the `warning`, `secondary-warning` and `secondary-success` kinds (`backgroundWarningDefault`, `fontOnSecondarySuccess`…) and the `extra-light-error` shadow. In light they are the colors Fuselage already gave them. In dark, the `secondary-warning` and `secondary-success` backgrounds are those of `secondary`, their text is `y200` and `g200` (`y1000` and `g1000` when disabled), a disabled `warning` is `y1000` with `#757575` text, and the `extra-light-error` shadow is the `extraLightError` stroke, `#f49aa6`. In high contrast, the `secondary-warning` and `secondary-success` text is `y1000` and `g1000`

- ([#43671](https://github.com/RocketChat/Rocket.Chat/pull/43671)) Adds the `zIndex` tokens of the planes a drag draws on, above the other layer tokens: `dropTarget` (9996), `dragShield` (9997), `dragPreview` (9999) and `dropIndicator` (10000)

- ([#43985](https://github.com/RocketChat/Rocket.Chat/pull/43985)) Adds the surface colors of a scrollbar thumb, `scrollbarThumb` and `scrollbarThumbHover`: a dark veil in light and high contrast, and in dark the light one Fuselage already gave it

- ([#43985](https://github.com/RocketChat/Rocket.Chat/pull/43985)) Adds the `size` token group, the scale for widths and heights: `x1`, `x2`, the multiples of 4 from `x4` to `x64`, and the icon steps `x15`, `x18` and `x22`, in JSON, SCSS (`rem`) and TypeScript declaration formats

- ([#44152](https://github.com/RocketChat/Rocket.Chat/pull/44152)) Adds the `status-font-on-primary` color, the text color of the primary status, with the values of `status-font-on-info` in the light, dark and high-contrast themes. Fuselage writes it as the theme key `rcx-status-font-on-primary`, and `Icon` takes it as a `color`.

## 0.37.0

### Minor Changes

- ([#43638](https://github.com/RocketChat/Rocket.Chat/pull/43638)) Adds the `zIndex` token group with the semantic layers `raised` (1), `overlap` (2), `sticky` (10) and `overlay` (100), in JSON, SCSS and TypeScript declaration formats

### Patch Changes

- ([#43619](https://github.com/RocketChat/Rocket.Chat/pull/43619)) Declares the JSON token files with `export =` and ships `dist/package.json` as `{"type": "commonjs"}`, so TypeScript types a default import of them correctly from ES module packages too.

## 0.37.0-rc.0

### Minor Changes

- ([#43638](https://github.com/RocketChat/Rocket.Chat/pull/43638)) Adds the `zIndex` token group with the semantic layers `raised` (1), `overlap` (2), `sticky` (10) and `overlay` (100), in JSON, SCSS and TypeScript declaration formats

### Patch Changes

- ([#43619](https://github.com/RocketChat/Rocket.Chat/pull/43619)) Declares the JSON token files with `export =` and ships `dist/package.json` as `{"type": "commonjs"}`, so TypeScript types a default import of them correctly from ES module packages too.

## 0.36.0

### Minor Changes

- ([#43021](https://github.com/RocketChat/Rocket.Chat/pull/43021)) Adds the spacing scale (`x4` to `x40`) as `spacing.json` and a `$spacing` SCSS map

- ([#42755](https://github.com/RocketChat/Rocket.Chat/pull/42755)) Synced the status font tokens with the Figma color system: added the `y950` color, and updated `font-on-warning` (light and dark) and `font-on-info` (high-contrast and dark).

### Patch Changes

- ([#42755](https://github.com/RocketChat/Rocket.Chat/pull/42755)) Moved `@rocket.chat/fuselage-tokens` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.35.0 release. The published token files are unchanged.

## 0.36.0-rc.0

### Minor Changes

- ([#43021](https://github.com/RocketChat/Rocket.Chat/pull/43021)) Adds the spacing scale (`x4` to `x40`) as `spacing.json` and a `$spacing` SCSS map

- ([#42755](https://github.com/RocketChat/Rocket.Chat/pull/42755)) Synced the status font tokens with the Figma color system: added the `y950` color, and updated `font-on-warning` (light and dark) and `font-on-info` (high-contrast and dark).

### Patch Changes

- ([#42755](https://github.com/RocketChat/Rocket.Chat/pull/42755)) Moved `@rocket.chat/fuselage-tokens` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.35.0 release. The published token files are unchanged.

## 0.35.0

### Minor Changes

- [#2100](https://github.com/RocketChat/fuselage/pull/2100) [`4eb68c8`](https://github.com/RocketChat/fuselage/commit/4eb68c8d33e5704ee24905f272fd085d3244f8f7) Thanks [@tassoevan](https://github.com/tassoevan)! - Restricts border radius and border width token names

## 0.34.0

### Minor Changes

- [#2148](https://github.com/RocketChat/fuselage/pull/2148) [`0d8e038`](https://github.com/RocketChat/fuselage/commit/0d8e038801972ec29ad2fb1d26da088af05b7b23) Thanks [@tassoevan](https://github.com/tassoevan)! - feat(fuselage-tokens)!: Rework the token build and its output formats

### Patch Changes

- [#2144](https://github.com/RocketChat/fuselage/pull/2144) [`695158b`](https://github.com/RocketChat/fuselage/commit/695158b0dc55d2a994424bb3faeefac6c5389a8f) Thanks [@ivans-netto](https://github.com/ivans-netto)! - fix(fuselage-tokens): badge level-1 contrast a11y failing

## 0.33.2

### Patch Changes

- [#1471](https://github.com/RocketChat/fuselage/pull/1471) [`0b4e37a`](https://github.com/RocketChat/fuselage/commit/0b4e37aea8ca562d7cdf453824dd5c514ede349d) Thanks [@aleksandernsilva](https://github.com/aleksandernsilva)! - fix(fuselage-tokens): incorrect color tokens on Button's success variant

## 0.33.1

### Patch Changes

- [#1349](https://github.com/RocketChat/fuselage/pull/1349) [`bfe0abfb0`](https://github.com/RocketChat/fuselage/commit/bfe0abfb0bc2f828a0b6675f4719509d978a0a0f) Thanks [@juliajforesti](https://github.com/juliajforesti)! - fix(fuselage-tokens): added whole dist folder to published files list

## 0.33.0

### Minor Changes

- [#1289](https://github.com/RocketChat/fuselage/pull/1289) [`a40d471bd`](https://github.com/RocketChat/fuselage/commit/a40d471bdf71babf652f5df3108a05d92f08d975) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(fuselage): new `PaletteStyleTag` component

## 0.32.0

### Minor Changes

- [#1128](https://github.com/RocketChat/fuselage/pull/1128) [`6db5cb214`](https://github.com/RocketChat/fuselage/commit/6db5cb2141bf42c9622c5846701e5b26392a1ada) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(fuselage, fuselage-tokens): Update primitive tokens

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.31.0](https://github.com/RocketChat/fuselage/compare/v0.30.1...v0.31.0) (2021-12-28)

### Features

- New hooks for element size tracking ([#413](https://github.com/RocketChat/fuselage/issues/413)) ([8ca682c](https://github.com/RocketChat/fuselage/commit/8ca682c636d2e4813f7d346cb881513382be63cf))

# [0.30.0](https://github.com/RocketChat/fuselage/compare/v0.29.0...v0.30.0) (2021-10-06)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.29.0](https://github.com/RocketChat/fuselage/compare/v0.28.0...v0.29.0) (2021-08-31)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.28.0](https://github.com/RocketChat/fuselage/compare/v0.27.0...v0.28.0) (2021-07-30)

### Features

- styled API; monorepo grooming ([#482](https://github.com/RocketChat/fuselage/issues/482)) ([1b6b70c](https://github.com/RocketChat/fuselage/commit/1b6b70cf67ec16927b1566adc2350295a8927223))

# [0.27.0](https://github.com/RocketChat/fuselage/compare/v0.26.0...v0.27.0) (2021-06-28)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.26.0](https://github.com/RocketChat/fuselage/compare/v0.25.0...v0.26.0) (2021-05-28)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.25.0](https://github.com/RocketChat/fuselage/compare/v0.24.0...v0.25.0) (2021-05-19)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.24.0](https://github.com/RocketChat/fuselage/compare/v0.23.0...v0.24.0) (2021-04-28)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.23.0](https://github.com/RocketChat/fuselage/compare/v0.22.0...v0.23.0) (2021-04-01)

### Bug Fixes

- **npm:** Wrong paths in "files" field of package.json ([6d3c811](https://github.com/RocketChat/fuselage/commit/6d3c811f6fd747de7f47aff145902d88476272ee))

# [0.22.0](https://github.com/RocketChat/fuselage/compare/v0.21.0...v0.22.0) (2021-02-26)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.21.0](https://github.com/RocketChat/fuselage/compare/v0.20.3...v0.21.0) (2021-01-31)

### Features

- Built modules for design tokens ([#356](https://github.com/RocketChat/fuselage/issues/356)) ([f9c3449](https://github.com/RocketChat/fuselage/commit/f9c344953b8161a4385cab3a3dcc8b6a7210446f))

## [0.20.1](https://github.com/RocketChat/fuselage/compare/v0.20.0...v0.20.1) (2020-12-22)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.20.0](https://github.com/RocketChat/fuselage/compare/v0.19.0...v0.20.0) (2020-12-21)

### Features

- Add xxxl breakpoint ([#353](https://github.com/RocketChat/fuselage/issues/353)) ([eb6a10f](https://github.com/RocketChat/fuselage/commit/eb6a10f72deb3b260873217d391a5bc34fd808e4))
- Breakpoint xxl ([#351](https://github.com/RocketChat/fuselage/issues/351)) ([c049c9b](https://github.com/RocketChat/fuselage/commit/c049c9b85b6764d25b11519ca6a6dc159cda754f))

# [0.19.0](https://github.com/RocketChat/fuselage/compare/v0.18.0...v0.19.0) (2020-11-28)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.18.0](https://github.com/RocketChat/fuselage/compare/v0.17.3...v0.18.0) (2020-11-16)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.17.2](https://github.com/RocketChat/fuselage/compare/v0.17.1...v0.17.2) (2020-10-28)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.17.1](https://github.com/RocketChat/fuselage/compare/v0.17.0...v0.17.1) (2020-10-26)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.17.0](https://github.com/RocketChat/fuselage/compare/v0.16.0...v0.17.0) (2020-10-25)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.16.0](https://github.com/RocketChat/fuselage/compare/v0.15.1...v0.16.0) (2020-09-30)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.15.1](https://github.com/RocketChat/fuselage/compare/v0.15.0...v0.15.1) (2020-09-22)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.15.0](https://github.com/RocketChat/fuselage/compare/v0.14.1...v0.15.0) (2020-09-17)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.14.1](https://github.com/RocketChat/fuselage/compare/v0.14.0...v0.14.1) (2020-08-22)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.14.0](https://github.com/RocketChat/fuselage/compare/v0.13.2...v0.14.0) (2020-08-18)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.13.1](https://github.com/RocketChat/fuselage/compare/v0.13.0...v0.13.1) (2020-07-17)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.13.0](https://github.com/RocketChat/fuselage/compare/v0.12.0...v0.13.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.12.0](https://github.com/RocketChat/fuselage/compare/v0.11.0...v0.12.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.11.0](https://github.com/RocketChat/fuselage/compare/v0.10.0...v0.11.0) (2020-07-11)

### Features

- useStableArray, useBreakpoints, useMediaQueries ([#253](https://github.com/RocketChat/fuselage/issues/253)) ([09f95ed](https://github.com/RocketChat/fuselage/commit/09f95edd7f296de45bc62caa16a1f43848fe3027))

# [0.10.0](https://github.com/RocketChat/fuselage/compare/v0.9.0...v0.10.0) (2020-06-20)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.9.0](https://github.com/RocketChat/fuselage/compare/v0.8.0...v0.9.0) (2020-05-21)

### Features

- New Box props ([#213](https://github.com/RocketChat/fuselage/issues/213)) ([b593875](https://github.com/RocketChat/fuselage/commit/b593875f3561e334412f9d7e2fbe81007ed8098e))

# [0.8.0](https://github.com/RocketChat/fuselage/compare/v0.7.1...v0.8.0) (2020-04-22)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.7.1](https://github.com/RocketChat/fuselage/compare/v0.7.0...v0.7.1) (2020-04-01)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.7.0](https://github.com/RocketChat/fuselage/compare/v0.6.2...v0.7.0) (2020-04-01)

### Features

- Custom prop types and more props to Box ([#181](https://github.com/RocketChat/fuselage/issues/181)) ([119e815](https://github.com/RocketChat/fuselage/commit/119e815ac9a0b85c1649c53bab62390b25aae4b3))

## [0.6.2](https://github.com/RocketChat/fuselage/compare/v0.6.1...v0.6.2) (2020-03-31)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.6.1](https://github.com/RocketChat/fuselage/compare/v0.6.0...v0.6.1) (2020-03-24)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.6.0](https://github.com/RocketChat/fuselage/compare/v0.5.0...v0.6.0) (2020-03-20)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.5.0](https://github.com/RocketChat/fuselage/compare/v0.4.1...v0.5.0) (2020-03-20)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

## [0.4.1](https://github.com/RocketChat/fuselage/compare/v0.4.0...v0.4.1) (2020-03-16)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.4.0](https://github.com/RocketChat/fuselage/compare/v0.3.0...v0.4.0) (2020-03-10)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.3.0](https://github.com/RocketChat/fuselage/compare/v0.2.0...v0.3.0) (2020-02-17)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.30...v0.2.0) (2020-02-13)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.29](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.28...v0.2.0-alpha.29) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.28](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.27...v0.2.0-alpha.28) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.26](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.25...v0.2.0-alpha.26) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.25](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.24...v0.2.0-alpha.25) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.24](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.23...v0.2.0-alpha.24) (2020-02-09)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.23](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.22...v0.2.0-alpha.23) (2020-02-07)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.22](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.21...v0.2.0-alpha.22) (2020-02-07)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.21](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.20...v0.2.0-alpha.21) (2020-02-05)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.20](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.19...v0.2.0-alpha.20) (2020-02-01)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.19](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.18...v0.2.0-alpha.19) (2020-01-13)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.18](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.17...v0.2.0-alpha.18) (2019-12-31)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.15](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.14...v0.2.0-alpha.15) (2019-11-05)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.14](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.13...v0.2.0-alpha.14) (2019-10-28)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.13](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.12...v0.2.0-alpha.13) (2019-10-25)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.12](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.11...v0.2.0-alpha.12) (2019-10-24)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.11](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.10...v0.2.0-alpha.11) (2019-10-22)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.10](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.9...v0.2.0-alpha.10) (2019-10-18)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.9](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.8...v0.2.0-alpha.9) (2019-10-17)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.8](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.7...v0.2.0-alpha.8) (2019-10-16)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens

# [0.2.0-alpha.7](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.6...v0.2.0-alpha.7) (2019-10-14)

### Features

- Form components ([#66](https://github.com/RocketChat/fuselage/issues/66)) ([39e086a](https://github.com/RocketChat/fuselage/commit/39e086ae398556dc445a9f5ebf52b31acddc44cf))

# [0.2.0-alpha.6](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.5...v0.2.0-alpha.6) (2019-10-09)

**Note:** Version bump only for package @rocket.chat/fuselage-tokens
