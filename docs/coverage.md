# Code Coverage

This document explains how code coverage instrumentation works in Rocket.Chat's build and CI pipeline.

## Overview

Coverage is collected during E2E test runs (API, UI, Livechat) to measure how much of the code is exercised by tests.
The instrumentation uses [Istanbul](https://istanbul.js.org/)-compatible tooling, which injects counters
(`__coverage__`) into the compiled code at build time. Builds run with `BABEL_ENV=coverage` are instrumented;
production builds are not.

```
Build (istanbul-lib-instrument)  -->  Run tests  -->  Process exit writes the counters  -->  Merge & upload
```

## Server

`yarn build:server` (`apps/meteor/vite/serverBundle.mjs`) instruments the app's own server files as it bundles
them, naming each by its absolute source path. Workspace packages and `node_modules` are not instrumented. The build
also adds `dist/server/coverage.js`, loaded first by `start.js`: when `COVERAGE_REPORTER` is `json`, it writes
`globalThis.__coverage__` to `$COVERAGE_DIR/$COVERAGE_FILE_NAME` on process exit.

| Variable | Description | Example |
|---|---|---|
| `COVERAGE_DIR` | Output directory | `/tmp/coverage/api` |
| `COVERAGE_FILE_NAME` | Report filename | `api-1.json` |
| `COVERAGE_REPORTER` | Only `json` writes a report | `json` |

## Web client

The `rocketchat-coverage` plugin in `apps/meteor/vite/vite.config.mts` instruments the app's own client files (not
`node_modules`) with `istanbul-lib-instrument`, naming each by its absolute path. The UI e2e tests read the counters
from `window.__coverage__`.

## CI workflow

1. **Build**: the `build-rocketchat` action runs with `type: coverage`; the Docker image built from it runs the
   instrumented code.
2. **Test**: E2E tests run against the instrumented server with `COVERAGE_DIR`, `COVERAGE_FILE_NAME` and
   `COVERAGE_REPORTER=json` set. When the container stops after the tests, the server writes its JSON report.
3. **Merge**: `nyc merge` combines per-shard JSON reports into a single coverage file.
4. **Upload**: Coverage data is uploaded to Codecov.

## Unit tests (`apps/meteor`)

`yarn testunit` runs client Jest tests and server `node:test` tests in parallel. Both must pass. The LCOV reports are
`coverage/client/lcov.info` and `coverage/server/lcov.info` under `apps/meteor`. Server coverage uses nyc and excludes
`*.test.ts` files.

## Local development

To run an instrumented server locally:

```bash
cd apps/meteor
BABEL_ENV=coverage yarn build:client
BABEL_ENV=coverage NODE_ENV=production yarn build:server
rm -rf dist/private dist/_public && cp -R private dist/ && cp -RL _public dist/ && cp -R vite/dist/bundle dist/_public/
MONGO_URL=mongodb://localhost:3101/meteor PORT=3000 ROOT_URL=http://localhost:3000 \
	COVERAGE_DIR=/tmp/coverage COVERAGE_FILE_NAME=local.json COVERAGE_REPORTER=json yarn start
```

`yarn start` runs only the server: `MONGO_URL` has to point at a running MongoDB replica set, such as the one `yarn dev`
starts on port 3101. `yarn dev` links `dist/private` and `dist/_public` to the sources, which the `rm` removes before the
copies.

`yarn dev` serves the client from Vite's dev server and builds the server without instrumentation. Run the UI tests with
`E2E_COVERAGE=true` to collect the client counters in `.nyc_output`.
