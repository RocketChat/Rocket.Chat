// Builds the web client for the Rocket.Chat server to serve: `yarn build:ci` ships `vite/dist/bundle` with `_public/` as
// the server's client files, and the manifest goes to `private/`, which the server reads to put the entry into its page.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const dist = join(here, 'dist');

process.env.RC_CLIENT_TARGET = 'server';

await build({ configFile: join(here, 'vite.config.mts') });

cpSync(join(dist, '.vite/manifest.json'), join(appRoot, 'private/vite-manifest.json'));
// Meteor computes the version behind the new-version notice from the files in `public/`, so that folder holds only a
// file that changes with every client build.
mkdirSync(join(appRoot, 'public'), { recursive: true });
cpSync(join(dist, '.vite/manifest.json'), join(appRoot, 'public/vite-manifest.json'));
