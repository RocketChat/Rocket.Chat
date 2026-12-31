---
'@rocket.chat/fuselage': minor
---

Registers Fuselage's Tamagui config for TypeScript and restricts the style values it accepts to its tokens: a color that is not a theme key, a radius or layer string that is not a token, or a spacing or size string that is neither a token nor a CSS length is now a type error. Tokens are written by their Tamagui 3 names, without the `$` prefix (`x20`, `rcx-font-default`).

### Breaking for npm consumers

None. The restriction is a TypeScript check on Fuselage's own Tamagui frames: the config type is registered by the runtime entry, not by the published type declarations, so code that imports `@rocket.chat/fuselage` gets no new type errors, and nothing changes at runtime.

Inside Fuselage:

- Tokens are named without the `$` prefix: `'$x20'` and `'$space.x20'` become `'x20'`; the `$` forms are type errors.
- Colors take a theme key, `transparent` or `currentColor`; another string, such as `'#ff0000'`, is a type error.
- Radius and `zIndex` take a token of their scale or a number; another string, such as `'3px'`, is a type error.
- Sizes and spaces take a `size` or `space` token, a number or a CSS length; another string, such as `'huge'` or `'x5'`, is a type error.
- Frames that stated `alignItems: 'normal'` or `maxWidth: 'none'` now state `unset`, and the slider thumb and throbber dots write the `full` radius instead of `50%`/`100%`. Nothing changes visually.
