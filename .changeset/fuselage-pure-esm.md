---
'@rocket.chat/fuselage': minor
---

Ships as an ES module. The package is `"type": "module"`, and its bundle, `dist/fuselage.js`, is an ES module instead of CommonJS. The `ElementProps` type, which component props are built from, is now exported from the entry so code inferring those props can still name it. The design tokens are now bundled instead of imported from `@rocket.chat/fuselage-tokens` at runtime.
