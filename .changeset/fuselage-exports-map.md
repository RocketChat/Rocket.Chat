---
'@rocket.chat/fuselage': minor
---

Ships a single minified bundle, `dist/fuselage.js`, instead of a development and a production build picked by an `index.js` that read `NODE_ENV` at run time. `NODE_ENV` reads inside the bundle are left for the consumer's bundler to settle, as in any other library. An `exports` map now declares the entry; besides it, `exports` exposes the stylesheet (`dist/*.css`), the fonts (`dist/fonts/*`) and `package.json`, and deep imports into other `dist/` files no longer resolve. The development stylesheet and the development bundle's source map are no longer published.
