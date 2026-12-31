# Bundle Optimization: barrel imports (react-aria, react-stately, zod)

A barrel re-exports many modules from one entry point. The web client is built by Vite, which tree-shakes most barrels,
but not all of them: zod's locales stay in the bundle unless patched out.

## react-aria and react-stately

Import hooks and components from their sub-packages, not from the `react-aria` and `react-stately` barrels:

```typescript
// Not this
import { FocusScope } from 'react-aria';
import { useOverlayTriggerState } from 'react-stately';

// This
import { FocusScope } from '@react-aria/focus';
import { useOverlayTriggerState } from '@react-stately/overlays';
```

The barrels used to be patched down to the sub-packages in use, because Meteor's bundler did not tree-shake them. Vite
does: building the client without those patches made its JavaScript 1.2 KB smaller (2 KB gzip), so they were removed.

## Zod v4 locale barrel

### The Problem

Zod v4 re-exports all 50 locale files from its main entry point:

```js
// zod/v4/classic/external.js
export * as locales from "../locales/index.js";
```

This means `import { z } from 'zod'` pulls in error messages for Arabic, Hebrew, Thai, Russian, and 46 other languages — even though Rocket.Chat only uses the English locale (registered by default when constructing a classic schema).

**Measured impact:** Vite's tree-shaking does not drop the namespace re-export. Building the client without the patch adds 193 KB to its JavaScript (39 KB gzip).

### The Solution

A `yarn patch` on `zod@4.6.7` removes the locale barrel exports from the classic, core, and mini entry points in both ESM and CommonJS, including their `.d.ts` and `.d.cts` declarations. Types therefore reject the unavailable `z.locales` and `z.core.locales` APIs. The English locale remains loaded separately by classic schema construction. All other locales remain available for explicit import if needed:

```typescript
// Still works:
import pt from 'zod/v4/locales/pt.js';
import { config } from 'zod';
config(pt());
```

### What requires attention

#### Upgrading zod

When upgrading zod, the patch must be re-created:

1. Remove the old patch reference from `package.json` resolutions
2. Delete `.yarn/patches/zod-*.patch`
3. Run `yarn install`
4. Run `yarn patch zod@npm:<new-version>`
5. Remove `export * as locales` from `v4/classic/external.js`, `v4/core/index.js`, and `v4/mini/external.js`
6. Remove the `exports.locales` require and its entry in the export-initialization chain from the corresponding `.cjs` files; preserve the CommonJS export-sealing code and the separate English locale import in classic schemas
7. Remove `export * as locales` from the corresponding `.d.ts` and `.d.cts` barrels so the declared API matches the runtime
8. Run `yarn patch-commit -s <patch-folder>` and point every existing zod patch resolution (including transitive ranges) at the new patch

#### If zod locales are needed at runtime

If a feature requires localized zod error messages (e.g., form validation in the user's language), import the specific locale directly instead of relying on the barrel:

```typescript
import de from 'zod/v4/locales/de.js';
import { config } from 'zod';
config(de());
```

This loads only the one locale needed (~3 KB) instead of all 50 (~147 KB).

## How to analyze the bundle

`yarn size:client` in `apps/meteor` builds the client and reports its size by chunk and module; `--json` and
`--compare` measure a change against a base. To look inside a chunk, run
[`source-map-explorer`](https://github.com/danvk/source-map-explorer) on it and its `.map` in `vite/dist/bundle`.
