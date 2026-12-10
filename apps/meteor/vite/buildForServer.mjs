// Builds the web client for the Rocket.Chat server to serve: `yarn build:ci` ships `vite/dist` as the server's client
// files, and the manifest goes to `private/`, which the server reads to put the entry into its page.
import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const dist = join(here, 'dist');

process.env.RC_CLIENT_TARGET = 'server';

// Vite copies `public/` into the build, so the previous copy has to be gone first or it is carried along.
rmSync(join(appRoot, 'public/vite-manifest.json'), { force: true });

await build({ configFile: join(here, 'vite.config.mts') });

cpSync(join(dist, '.vite/manifest.json'), join(appRoot, 'private/vite-manifest.json'));
// Meteor computes the version behind the new-version notice from the files it ships, so it gets one that changes with
// every client build.
cpSync(join(dist, '.vite/manifest.json'), join(appRoot, 'public/vite-manifest.json'));
