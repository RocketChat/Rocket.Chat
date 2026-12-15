---
'@rocket.chat/fuselage': minor
---

Registers Fuselage's Tamagui config for TypeScript and restricts the style values it accepts to its tokens: a color that is not a theme key, a radius or layer string that is not a token, or a spacing or size string that is neither a token nor a CSS length is now a type error. Tokens are written by their Tamagui 3 names, without the `$` prefix (`x20`, `rcx-font-default`).
