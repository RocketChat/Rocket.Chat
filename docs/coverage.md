# Code Coverage

This document explains how code coverage instrumentation works in Rocket.Chat's build and CI pipeline.

## Overview

Coverage is collected during E2E test runs (API, UI, Livechat) to measure how much of the code is exercised by tests,
from builds run with `BABEL_ENV=coverage`. Each side collects it the way that slows its tests the least, and both end up
as [Istanbul](https://istanbul.js.org/) reports:

- **Server**: the build injects Istanbul counters (`__coverage__`) into the app's own code. V8's built-in coverage is
  slower here, because it slows everything the process runs, dependencies included.
- **Web client**: the browser records what ran with V8's built-in coverage, and the recordings are converted to Istanbul
  after the tests. Counters would triple the JavaScript each page loads.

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

A coverage build is the production one without minification, which merges statements and so hides which source lines ran.
With `E2E_COVERAGE=true`, the UI e2e fixtures (`apps/meteor/tests/e2e/utils/coverage.ts`) write one recording per page to
`apps/meteor/.v8_coverage`. `apps/meteor/vite/clientCoverage.mjs` then:

- `merge`: joins the recordings of a run into one file.
- `report`: converts recordings to an Istanbul report of the app's own sources. It needs the bundle the tests ran, with
  its source maps.

The conversion reads the syntax tree of each chunk (`ast-v8-to-istanbul`), so it counts the same statements as Istanbul.
`c8` and `v8-to-istanbul` count every line, blank lines and comments included, and their totals can't be compared.

## CI workflow

1. **Build**: the `build-rocketchat` action runs with `type: coverage`; the Docker image built from it runs the
   instrumented server and serves the unminified client.
2. **Test**: E2E tests run against the instrumented server with `COVERAGE_DIR`, `COVERAGE_FILE_NAME` and
   `COVERAGE_REPORTER=json` set. When the container stops after the tests, the server writes its JSON report.
   Each UI shard merges the recordings of its pages instead.
3. **Report**: the `report-coverage` job converts the UI recordings with the bundle in the `build-coverage` artifact, and
   `nyc report` combines the reports of all shards into one LCOV file for the API and one for the UI.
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

Then run the UI tests against it and convert what they recorded:

```bash
E2E_COVERAGE=true yarn test:e2e
node vite/clientCoverage.mjs report .v8_coverage vite/dist/bundle .nyc_output/ui.json
yarn test:e2e:nyc
```

`yarn dev` serves the client from Vite's dev server, which the UI tests can't collect coverage from, and builds the server
without instrumentation.
