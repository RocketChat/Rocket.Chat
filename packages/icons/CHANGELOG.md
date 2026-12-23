# Change Log

## 0.54.0-rc.0

### Minor Changes

- ([#44176](https://github.com/RocketChat/Rocket.Chat/pull/44176)) Adds the `magnifier-plus`, `magnifier-minus` and `arrows-outwards` icons

- ([#44480](https://github.com/RocketChat/Rocket.Chat/pull/44480)) Adds the `pen-nib`, `rectangle`, `line` and `line-arrow` icons

## 0.53.0

### Minor Changes

- ([#43512](https://github.com/RocketChat/Rocket.Chat/pull/43512)) Ships only an ES module build. The CommonJS build and `dist/index.mjs` are gone: `dist/index.js` is now the ES module, and the package declares an `exports` map that still exposes the generated stylesheet, font and SVG files under `dist`. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later), and read the character map from `require('@rocket.chat/icons').default`.

### Patch Changes

- ([#43351](https://github.com/RocketChat/Rocket.Chat/pull/43351) by [@lakshaydevoo-arch](https://github.com/lakshaydevoo-arch)) Fixes the `chevron-left` and `chevron-right` icons, which pointed opposite to their names, and updates the components that used the opposite icon to compensate. The marketplace screenshot carousel's previous and next buttons now have accessible labels

- ([#42773](https://github.com/RocketChat/Rocket.Chat/pull/42773)) Fixes eight icons whose holes rendered filled in the icon font, although their SVGs were right: `sidebar`, `square-slash` and `voicemail` showed as solid blocks, and `bell-dot`, `eye`, `note`, `prune` and `share-alt` lost their clapper, pupil, folded corner, page and top node

## 0.53.0-rc.0

### Minor Changes

- ([#43512](https://github.com/RocketChat/Rocket.Chat/pull/43512)) Ships only an ES module build. The CommonJS build and `dist/index.mjs` are gone: `dist/index.js` is now the ES module, and the package declares an `exports` map that still exposes the generated stylesheet, font and SVG files under `dist`. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later), and read the character map from `require('@rocket.chat/icons').default`.

### Patch Changes

- ([#43351](https://github.com/RocketChat/Rocket.Chat/pull/43351) by [@lakshaydevoo-arch](https://github.com/lakshaydevoo-arch)) Fixes the `chevron-left` and `chevron-right` icons, which pointed opposite to their names, and updates the components that used the opposite icon to compensate. The marketplace screenshot carousel's previous and next buttons now have accessible labels

- ([#42773](https://github.com/RocketChat/Rocket.Chat/pull/42773)) Fixes eight icons whose holes rendered filled in the icon font, although their SVGs were right: `sidebar`, `square-slash` and `voicemail` showed as solid blocks, and `bell-dot`, `eye`, `note`, `prune` and `share-alt` lost their clapper, pupil, folded corner, page and top node

## 0.52.0

### Minor Changes

- ([#42659](https://github.com/RocketChat/Rocket.Chat/pull/42659)) Redraws the `login` and `sign-out` icons to match the current iconography. `login` now has its bracket on the right, with the arrow pointing into it. `sign-out` is an alias of `exit`, so `exit` changes too.

### Patch Changes

- ([#42607](https://github.com/RocketChat/Rocket.Chat/pull/42607)) Moved `@rocket.chat/icons` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.51.0 release. The icon set, its names and its code points are unchanged.

## 0.52.0-rc.0

### Minor Changes

- ([#42659](https://github.com/RocketChat/Rocket.Chat/pull/42659)) Redraws the `login` and `sign-out` icons to match the current iconography. `login` now has its bracket on the right, with the arrow pointing into it. `sign-out` is an alias of `exit`, so `exit` changes too.

### Patch Changes

- ([#42607](https://github.com/RocketChat/Rocket.Chat/pull/42607)) Moved `@rocket.chat/icons` into the Rocket.Chat monorepo, continuing from the frozen Fuselage 0.51.0 release. The icon set, its names and its code points are unchanged.

## 0.51.0

### Minor Changes

- [#2215](https://github.com/RocketChat/fuselage/pull/2215) [`8596894`](https://github.com/RocketChat/fuselage/commit/8596894b28f26444c9b2128a57d896b8a0c1d69d) Thanks [@nazabucciarelli](https://github.com/nazabucciarelli)! - feat(icons): add address-book-plus & book-clock - [#2215](https://github.com/RocketChat/fuselage/issues/2215)

## 0.50.0

### Minor Changes

- [#2198](https://github.com/RocketChat/fuselage/pull/2198) [`a3e9b14`](https://github.com/RocketChat/fuselage/commit/a3e9b14b6eb12dfda07707c8f1d968b26b84d7d0) Thanks [@ivans-netto](https://github.com/ivans-netto)! - feat(icons): Add `folder-star` icon

## 0.49.0

### Minor Changes

- [#2161](https://github.com/RocketChat/fuselage/pull/2161) [`fb7bd1a`](https://github.com/RocketChat/fuselage/commit/fb7bd1a438375fee0e68ea752cac22d3eff61b28) Thanks [@ivans-netto](https://github.com/ivans-netto)! - feat(icons): Sync the icon set with Figma

## 0.48.0

### Minor Changes

- [#1958](https://github.com/RocketChat/fuselage/pull/1958) [`a4dbce5`](https://github.com/RocketChat/fuselage/commit/a4dbce5903564ed72981f72335d89292ee7605f0) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(icons): Add `arrow-from-cross-box` and `arrow-to-square-box`

## 0.47.0

### Minor Changes

- [#1882](https://github.com/RocketChat/fuselage/pull/1882) [`8a5295f`](https://github.com/RocketChat/fuselage/commit/8a5295f2276ac8fbc91c4a25577ab87ee1438bb9) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(icons): add `desktop-arrow-up`, `desktop-cross`, `pin-filled` and update `pin`

## 0.46.0

### Minor Changes

- [#1797](https://github.com/RocketChat/fuselage/pull/1797) [`0853dd0`](https://github.com/RocketChat/fuselage/commit/0853dd071a1e6d20975bd3809e5ef68761761311) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(icons): Add `arrow-down-left`, `arrow-up-right` & `phone-question-mark` icons

## 0.45.0

### Minor Changes

- [#1776](https://github.com/RocketChat/fuselage/pull/1776) [`0570354`](https://github.com/RocketChat/fuselage/commit/05703544cffbda62a86ebe60e4415d658a5131e3) Thanks [@MartinSchoeler](https://github.com/MartinSchoeler)! - Adds the `team-shield` and `hash-shield` icons to fuselage

## 0.44.0

### Minor Changes

- [#1735](https://github.com/RocketChat/fuselage/pull/1735) [`6491003`](https://github.com/RocketChat/fuselage/commit/649100377de493107403024524d5a4163d60b499) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(icons): Add `phone-plus` icon and update existing phone related icons

## 0.43.0

### Minor Changes

- [#1640](https://github.com/RocketChat/fuselage/pull/1640) [`5c8eff6`](https://github.com/RocketChat/fuselage/commit/5c8eff6a39eb509685536ce34bdb49f16dcd88c8) Thanks [@dougfabris](https://github.com/dougfabris)! - feat(icons): Add new inbox icon

- [#1626](https://github.com/RocketChat/fuselage/pull/1626) [`d3d7817`](https://github.com/RocketChat/fuselage/commit/d3d78172e0395575281526c2925eba86d7c95d50) Thanks [@gabriellsh](https://github.com/gabriellsh)! - feat(icons): Add new `stacked-meatballs`

## 0.42.0

### Minor Changes

- [#1603](https://github.com/RocketChat/fuselage/pull/1603) [`cc50d41`](https://github.com/RocketChat/fuselage/commit/cc50d41a75715c3c2cfcbfeedb9e10a41c7a4795) Thanks [@yash-rajpal](https://github.com/yash-rajpal)! - feat(icons): Add/Modify video icons

## 0.41.0

### Minor Changes

- [#1597](https://github.com/RocketChat/fuselage/pull/1597) [`4f8bec1`](https://github.com/RocketChat/fuselage/commit/4f8bec13b7691dcccb18c6155a39558ef62ed28a) Thanks [@dougfabris](https://github.com/dougfabris)! - feat(icons): Add arrow-back-up icon

## 0.40.0

### Minor Changes

- [#1523](https://github.com/RocketChat/fuselage/pull/1523) [`7bf080f`](https://github.com/RocketChat/fuselage/commit/7bf080f512c160da6c8f79a3c3ba3cd783b17402) Thanks [@dougfabris](https://github.com/dougfabris)! - feat(icons): Add circle-unfilled new variations

## 0.39.0

### Minor Changes

- [#1462](https://github.com/RocketChat/fuselage/pull/1462) [`d255394`](https://github.com/RocketChat/fuselage/commit/d2553945363ce35adeb745fb398dc5673e80af23) Thanks [@dougfabris](https://github.com/dougfabris)! - feat(icons): New `question-mark` icon

## 0.38.0

### Minor Changes

- [#1425](https://github.com/RocketChat/fuselage/pull/1425) [`f37f5f1a`](https://github.com/RocketChat/fuselage/commit/f37f5f1a42bc9f27f77d3be9a635585230298bac) Thanks [@aleksandernsilva](https://github.com/aleksandernsilva)! - feat(icons): Add icon pause-shape-unfilled

## 0.37.0

### Minor Changes

- [#1414](https://github.com/RocketChat/fuselage/pull/1414) [`7f1e904d`](https://github.com/RocketChat/fuselage/commit/7f1e904def9a51961e27bdd1c37c3144f5ab9744) Thanks [@tiagoevanp](https://github.com/tiagoevanp)! - feat(icons): Add new and updated icons

## 0.36.0

### Minor Changes

- [#1379](https://github.com/RocketChat/fuselage/pull/1379) [`cef91c8dc`](https://github.com/RocketChat/fuselage/commit/cef91c8dc646a4e9fc256eed6138eef108ee996c) Thanks [@dougfabris](https://github.com/dougfabris)! - feat(icons): New check-single icon

## 0.35.0

### Minor Changes

- [#1367](https://github.com/RocketChat/fuselage/pull/1367) [`e44d4da08`](https://github.com/RocketChat/fuselage/commit/e44d4da086324d7893696c0e240a9a800c01f1bb) Thanks [@dougfabris](https://github.com/dougfabris)! - feat(icons): Add double-check icon

## 0.34.0

### Minor Changes

- [#1323](https://github.com/RocketChat/fuselage/pull/1323) [`9ccc4e79f`](https://github.com/RocketChat/fuselage/commit/9ccc4e79f76c1ef2b182065883bd66a91860bc96) Thanks [@dougfabris](https://github.com/dougfabris)! - feat(icons): New circle-unfilled

## 0.33.0

### Minor Changes

- [#1266](https://github.com/RocketChat/fuselage/pull/1266) [`cc8e86b2f`](https://github.com/RocketChat/fuselage/commit/cc8e86b2f1ecf43c412e03c07430aecae6ccab29) Thanks [@juliajforesti](https://github.com/juliajforesti)! - feat(icons): new `arrow-up` icon

## 0.32.0

### Minor Changes

- [#1163](https://github.com/RocketChat/fuselage/pull/1163) [`756aef7b2`](https://github.com/RocketChat/fuselage/commit/756aef7b20a335ed8b4a85261f06bf05a8a5ea47) Thanks [@hugocostadev](https://github.com/hugocostadev)! - feat(icons): Add rocketchat icon

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.31.0](https://github.com/RocketChat/fuselage/compare/v0.30.1...v0.31.0) (2021-12-28)

### Features

- **icons:** New icons ([#596](https://github.com/RocketChat/fuselage/issues/596)) ([c54702b](https://github.com/RocketChat/fuselage/commit/c54702bc4a36e599f5ce84850c4f0ad0ebe29c27))
- New hooks for element size tracking ([#413](https://github.com/RocketChat/fuselage/issues/413)) ([8ca682c](https://github.com/RocketChat/fuselage/commit/8ca682c636d2e4813f7d346cb881513382be63cf))

# [0.30.0](https://github.com/RocketChat/fuselage/compare/v0.29.0...v0.30.0) (2021-10-06)

### Features

- **icons:** Update/Add icons (phone-in&out, dialpad, phone-disabled) ([#533](https://github.com/RocketChat/fuselage/issues/533)) ([2f3ae02](https://github.com/RocketChat/fuselage/commit/2f3ae02a6fc92d92e99e5be56a63670dda494e00))

# [0.29.0](https://github.com/RocketChat/fuselage/compare/v0.28.0...v0.29.0) (2021-08-31)

### Features

- **icons:** New icons ([#511](https://github.com/RocketChat/fuselage/issues/511)) ([1fa7748](https://github.com/RocketChat/fuselage/commit/1fa774819edea5b4bda9e58a6b272745c7c6ad57))

# [0.28.0](https://github.com/RocketChat/fuselage/compare/v0.27.0...v0.28.0) (2021-07-30)

### Features

- styled API; monorepo grooming ([#482](https://github.com/RocketChat/fuselage/issues/482)) ([1b6b70c](https://github.com/RocketChat/fuselage/commit/1b6b70cf67ec16927b1566adc2350295a8927223))

# [0.27.0](https://github.com/RocketChat/fuselage/compare/v0.26.0...v0.27.0) (2021-06-28)

**Note:** Version bump only for package @rocket.chat/icons

# [0.26.0](https://github.com/RocketChat/fuselage/compare/v0.25.0...v0.26.0) (2021-05-28)

**Note:** Version bump only for package @rocket.chat/icons

# [0.25.0](https://github.com/RocketChat/fuselage/compare/v0.24.0...v0.25.0) (2021-05-19)

**Note:** Version bump only for package @rocket.chat/icons

# [0.24.0](https://github.com/RocketChat/fuselage/compare/v0.23.0...v0.24.0) (2021-04-28)

**Note:** Version bump only for package @rocket.chat/icons

# [0.23.0](https://github.com/RocketChat/fuselage/compare/v0.22.0...v0.23.0) (2021-04-01)

### Bug Fixes

- **npm:** Wrong paths in "files" field of package.json ([6d3c811](https://github.com/RocketChat/fuselage/commit/6d3c811f6fd747de7f47aff145902d88476272ee))
- Speech balloon icon aliases ([#414](https://github.com/RocketChat/fuselage/issues/414)) ([5a0fa7c](https://github.com/RocketChat/fuselage/commit/5a0fa7c43359178005d4b05d60781f6613671e9e))

### Features

- New icon: pause-unfilled ([#416](https://github.com/RocketChat/fuselage/issues/416)) ([ba0eb1c](https://github.com/RocketChat/fuselage/commit/ba0eb1c39fb29d3b62e3e3312cd0916c8c7fac2d))
- New icons ([#407](https://github.com/RocketChat/fuselage/issues/407)) ([9e708b4](https://github.com/RocketChat/fuselage/commit/9e708b42a0a3003669e1c5e76dce84b8ef563e21))

# [0.22.0](https://github.com/RocketChat/fuselage/compare/v0.21.0...v0.22.0) (2021-02-26)

### Features

- Added new icons ([#391](https://github.com/RocketChat/fuselage/issues/391)) ([9436d1c](https://github.com/RocketChat/fuselage/commit/9436d1cc99f64ab0c90bccf77840295f9a744f7f))

# [0.21.0](https://github.com/RocketChat/fuselage/compare/v0.20.3...v0.21.0) (2021-01-31)

**Note:** Version bump only for package @rocket.chat/icons

## [0.20.1](https://github.com/RocketChat/fuselage/compare/v0.20.0...v0.20.1) (2020-12-22)

### Bug Fixes

- Clip icon ([#354](https://github.com/RocketChat/fuselage/issues/354)) ([a688d7c](https://github.com/RocketChat/fuselage/commit/a688d7c6e5ab870c5172c0db81b62dd5b7c6d9fc))

# [0.20.0](https://github.com/RocketChat/fuselage/compare/v0.19.0...v0.20.0) (2020-12-21)

**Note:** Version bump only for package @rocket.chat/icons

# [0.19.0](https://github.com/RocketChat/fuselage/compare/v0.18.0...v0.19.0) (2020-11-28)

**Note:** Version bump only for package @rocket.chat/icons

# [0.18.0](https://github.com/RocketChat/fuselage/compare/v0.17.3...v0.18.0) (2020-11-16)

### Bug Fixes

- Burger ([#328](https://github.com/RocketChat/fuselage/issues/328)) ([8ec4c27](https://github.com/RocketChat/fuselage/commit/8ec4c27e406f86dad6dac722d0edcfdae6c505c1))

### Features

- Menu burger ([#327](https://github.com/RocketChat/fuselage/issues/327)) ([f85c0b3](https://github.com/RocketChat/fuselage/commit/f85c0b3e5016ce08a278ffb2a8b987eeda31a767))

## [0.17.2](https://github.com/RocketChat/fuselage/compare/v0.17.1...v0.17.2) (2020-10-28)

**Note:** Version bump only for package @rocket.chat/icons

## [0.17.1](https://github.com/RocketChat/fuselage/compare/v0.17.0...v0.17.1) (2020-10-26)

**Note:** Version bump only for package @rocket.chat/icons

# [0.17.0](https://github.com/RocketChat/fuselage/compare/v0.16.0...v0.17.0) (2020-10-25)

### Features

- Added login icon, added badge wrapper ([#303](https://github.com/RocketChat/fuselage/issues/303)) ([70ae09c](https://github.com/RocketChat/fuselage/commit/70ae09c0d5f53d492a1367ad7097da3323be386f))

# [0.16.0](https://github.com/RocketChat/fuselage/compare/v0.15.1...v0.16.0) (2020-09-30)

### Bug Fixes

- Sidebar ([#288](https://github.com/RocketChat/fuselage/issues/288)) ([175cb7b](https://github.com/RocketChat/fuselage/commit/175cb7b4011f130035c02d9e541b67c04dfe5c30))

## [0.15.1](https://github.com/RocketChat/fuselage/compare/v0.15.0...v0.15.1) (2020-09-22)

**Note:** Version bump only for package @rocket.chat/icons

# [0.15.0](https://github.com/RocketChat/fuselage/compare/v0.14.1...v0.15.0) (2020-09-17)

### Features

- Sidebar Item ([#284](https://github.com/RocketChat/fuselage/issues/284)) ([44f8198](https://github.com/RocketChat/fuselage/commit/44f8198473f9d6385615aed59b855562dd3c784a))

## [0.14.1](https://github.com/RocketChat/fuselage/compare/v0.14.0...v0.14.1) (2020-08-22)

**Note:** Version bump only for package @rocket.chat/icons

# [0.14.0](https://github.com/RocketChat/fuselage/compare/v0.13.2...v0.14.0) (2020-08-18)

**Note:** Version bump only for package @rocket.chat/icons

## [0.13.1](https://github.com/RocketChat/fuselage/compare/v0.13.0...v0.13.1) (2020-07-17)

**Note:** Version bump only for package @rocket.chat/icons

# [0.13.0](https://github.com/RocketChat/fuselage/compare/v0.12.0...v0.13.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/icons

# [0.12.0](https://github.com/RocketChat/fuselage/compare/v0.11.0...v0.12.0) (2020-07-14)

**Note:** Version bump only for package @rocket.chat/icons

# [0.11.0](https://github.com/RocketChat/fuselage/compare/v0.10.0...v0.11.0) (2020-07-11)

**Note:** Version bump only for package @rocket.chat/icons

# [0.10.0](https://github.com/RocketChat/fuselage/compare/v0.9.0...v0.10.0) (2020-06-20)

### Bug Fixes

- Missing legacy icons ([#238](https://github.com/RocketChat/fuselage/issues/238)) ([1d74390](https://github.com/RocketChat/fuselage/commit/1d74390))

### Features

- Updated icons ([#188](https://github.com/RocketChat/fuselage/issues/188)) ([184e8ed](https://github.com/RocketChat/fuselage/commit/184e8ed))

# [0.9.0](https://github.com/RocketChat/fuselage/compare/v0.8.0...v0.9.0) (2020-05-21)

**Note:** Version bump only for package @rocket.chat/icons

# [0.8.0](https://github.com/RocketChat/fuselage/compare/v0.7.1...v0.8.0) (2020-04-22)

**Note:** Version bump only for package @rocket.chat/icons

## [0.7.1](https://github.com/RocketChat/fuselage/compare/v0.7.0...v0.7.1) (2020-04-01)

**Note:** Version bump only for package @rocket.chat/icons

# [0.7.0](https://github.com/RocketChat/fuselage/compare/v0.6.2...v0.7.0) (2020-04-01)

**Note:** Version bump only for package @rocket.chat/icons

## [0.6.2](https://github.com/RocketChat/fuselage/compare/v0.6.1...v0.6.2) (2020-03-31)

**Note:** Version bump only for package @rocket.chat/icons

## [0.6.1](https://github.com/RocketChat/fuselage/compare/v0.6.0...v0.6.1) (2020-03-24)

**Note:** Version bump only for package @rocket.chat/icons

# [0.6.0](https://github.com/RocketChat/fuselage/compare/v0.5.0...v0.6.0) (2020-03-20)

**Note:** Version bump only for package @rocket.chat/icons

# [0.5.0](https://github.com/RocketChat/fuselage/compare/v0.4.1...v0.5.0) (2020-03-20)

**Note:** Version bump only for package @rocket.chat/icons

## [0.4.1](https://github.com/RocketChat/fuselage/compare/v0.4.0...v0.4.1) (2020-03-16)

**Note:** Version bump only for package @rocket.chat/icons

# [0.4.0](https://github.com/RocketChat/fuselage/compare/v0.3.0...v0.4.0) (2020-03-10)

**Note:** Version bump only for package @rocket.chat/icons

# [0.3.0](https://github.com/RocketChat/fuselage/compare/v0.2.0...v0.3.0) (2020-02-17)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.30...v0.2.0) (2020-02-13)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.29](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.28...v0.2.0-alpha.29) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.28](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.27...v0.2.0-alpha.28) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.26](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.25...v0.2.0-alpha.26) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.25](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.24...v0.2.0-alpha.25) (2020-02-10)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.24](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.23...v0.2.0-alpha.24) (2020-02-09)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.23](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.22...v0.2.0-alpha.23) (2020-02-07)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.22](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.21...v0.2.0-alpha.22) (2020-02-07)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.21](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.20...v0.2.0-alpha.21) (2020-02-05)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.20](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.19...v0.2.0-alpha.20) (2020-02-01)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.19](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.18...v0.2.0-alpha.19) (2020-01-13)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.18](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.17...v0.2.0-alpha.18) (2019-12-31)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.16](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.15...v0.2.0-alpha.16) (2019-11-12)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.15](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.14...v0.2.0-alpha.15) (2019-11-05)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.14](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.13...v0.2.0-alpha.14) (2019-10-28)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.13](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.12...v0.2.0-alpha.13) (2019-10-25)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.12](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.11...v0.2.0-alpha.12) (2019-10-24)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.11](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.10...v0.2.0-alpha.11) (2019-10-22)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.10](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.9...v0.2.0-alpha.10) (2019-10-18)

**Note:** Version bump only for package @rocket.chat/icons

# [0.2.0-alpha.9](https://github.com/RocketChat/fuselage/compare/v0.2.0-alpha.8...v0.2.0-alpha.9) (2019-10-17)

### Bug Fixes

- Explicit publish config ([#70](https://github.com/RocketChat/fuselage/issues/70)) ([21f9389](https://github.com/RocketChat/fuselage/commit/21f938991a58544c349e79b4e35284a4e51eb61b))

# [0.2.0-alpha.0](https://github.com/RocketChat/fuselage/compare/v0.1.1-alpha.1...v0.2.0-alpha.0) (2019-08-16)

**Note:** Version bump only for package @rocket.chat/icons

## [0.1.1-alpha.1](https://github.com/RocketChat/fuselage/compare/v0.1.1-alpha.0...v0.1.1-alpha.1) (2019-08-15)

### Bug Fixes

- Add missing ref support ([#43](https://github.com/RocketChat/fuselage/issues/43)) ([b62cbfc](https://github.com/RocketChat/fuselage/commit/b62cbfc))
