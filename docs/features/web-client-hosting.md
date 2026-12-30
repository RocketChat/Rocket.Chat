# Web client hosting

The web client is built by Vite. By default the Rocket.Chat server serves it: the server renders the
page and the page loads the client. This page explains how that works and how to serve the client from another host.

## How the server serves the client

`yarn build:client` (`apps/meteor/vite/buildForServer.mjs`) builds the client with `RC_CLIENT_TARGET=server` and
copies:

- `vite/dist/.vite/manifest.json` to `private/vite-manifest.json`, which the server reads;
- the livechat widget from `packages/livechat/dist`, without its source maps, to `_public/livechat`, and its page to
  `private/livechat/index.html`. `yarn dev` copies it too, unless `RC_SERVER_URL` is set.

`yarn build:ci` runs it before `yarn build:server`, then copies `private/` to `dist/private`, and `_public/` (following its
symlinks into `node_modules`) and `vite/dist/bundle` to `dist/_public`. The server serves the client's static files from
`dist/_public` in a build, and from `_public/` under `yarn dev` (see [HTTP server](http-server.md#client-files)). The
Docker images strip the source maps from that directory.

The root app renders the page (`server/lib/ui-master/page.ts`) for a `GET` or `HEAD` no route answered,
under the path prefix. It holds:

- the head and body injections of `server/lib/ui-master` (title, metas, favicons, theme variables, custom CSS and the
  `Custom_Script_*` scripts);
- the runtime config, with `ROOT_URL`, `ROOT_URL_PATH_PREFIX`, `isModern` and the client's version under
  `autoupdate.versions`, as a JSON data block (`<script type="application/json" id="rc-runtime-config">`). The
  browser never runs a data block, so the Content-Security-Policy needs no inline script for it.
  `client/lib/meteorRuntimeConfig.ts` reads it, and falls back to `window.__meteor_runtime_config__` on a page built
  elsewhere;
- the client's entry, below.

The new-version notice compares that version with the one the server publishes to `meteor_autoupdate_clientVersions`.
The server names its client build by the Vite manifest and its release, or by `AUTOUPDATE_VERSION` when set, and in
production publishes it 2 to 9 minutes after it starts, so the pages still on the previous build don't all reload at
once.

At startup `server/lib/ui-master/clientEntry.ts` reads the manifest and adds to each page its entry's stylesheets, a
`modulepreload` for each chunk it imports up front, and its entry as a `<script type="module">`. No tag is inline, so
the Content-Security-Policy needs no change. The URLs get the prefix:
`CDN_PREFIX` when `CDN_PREFIX_ALL` is on, otherwise `CDN_JSCSS_PREFIX`, otherwise the `ROOT_URL` path prefix.

The client is built with a relative `base`, so its chunks, fonts and images load from wherever the entry loads: the
server root, a path prefix (`ROOT_URL=https://example.com/chat`) or a CDN. Their names carry a content hash, so the
server serves `/bundle/*` with `Cache-Control: public, max-age=31536000, immutable`.

### Pages

The client is one build with an entry per page, so the pages share chunks instead of each shipping its own React:

- `index.html`, the main app, answers every path but the ones below;
- `conference.html`, the conference window, answers `/conference/:id`. Its entry, `client/conferenceWindow`, starts the
  same providers and stores as the main app but only has the conference's screens. When it navigates to a path of the main
  app, such as `/home` or a room, it reloads, and the server answers with `index.html`. Each page registers the room
  routes `roomCoordinator` lists with what it shows there, so links to rooms have the same address in both.

`lib/clientPages.ts` lists the pages and says which one answers a path, for the server, the build and `yarn dev`. Pages
share the head and body injections and the runtime config; only the client's entry differs. The chunk groups that hold
the code loaded up front are split by which entries load it (`entriesAware`), so a page downloads only what it uses.

## Source maps

The build the server serves has hidden source maps: every chunk gets a `.map` next to it, but the chunk does not
reference it, so browsers never request one. The Docker images strip the maps; the build tarball keeps them, at
`apps/meteor/dist/_public/bundle/<chunk>.js.map`. That tarball is the CI artifact `build-production` and is
published at `https://download.rocket.chat/build/rocket.chat-<version>.tgz` for releases and at
`https://download.rocket.chat/build/rocket.chat-<version>.<commit>.tgz` for `develop` builds.

A chunk name carries its content hash, so a map named after the chunk belongs to that exact build. To debug a
workspace:

1. Download the tarball of the build the workspace runs and extract the maps. `<version>` is `info.version` and
   `<commit>` is the full `info.commit.hash` that `/api/info` returns to a user with `view-statistics`; anonymous
   callers only get the major and minor version.
   `tar xzf rocket.chat-<version>[.<commit>].tgz --wildcards 'bundle/apps/meteor/dist/_public/bundle/*.map'`.
2. Serve them with CORS, for example `npx http-server bundle/apps/meteor/dist/_public/bundle --cors -p 8080`.
3. In Chrome DevTools, open the chunk under Sources, right-click its code, choose **Add source map…** and enter
   `http://localhost:8080/<chunk>.js.map`. Firefox has the same entry in its debugger.

To map a stack trace without a browser, resolve each `chunk:line:column` against the same files with the
[`source-map`](https://www.npmjs.com/package/source-map) package.

## Serving the client from another host

### Through a CDN

Set `CDN_PREFIX` with `CDN_PREFIX_ALL` on (the default), or turn `CDN_PREFIX_ALL` off and set `CDN_JSCSS_PREFIX`, to a
CDN that pulls from the server. The server still renders the page, and the entry, chunks and stylesheets load from the
CDN. Nothing else changes.

### From your own host

`yarn build:vite` (without `RC_CLIENT_TARGET=server`) builds a standalone client into `apps/meteor/vite/dist`:
the HTML file of each page, `bundle/` and a copy of `_public/`. To serve it yourself, in front of a Rocket.Chat server:

1. Serve `vite/dist` as static files. Answer page navigations (`GET` requests that accept `text/html`) with
   `index.html` (`conference.html` at `/conference/:id`), since the client routes on the browser side, except under the
   server's own pages: `/api`, `/api-docs`, `/oauth`, `/_oauth`, `/_saml`, `/_cas`, `/file-upload`, `/file-decrypt`,
   `/data-export` and `/livechat`. Of those, only `/oauth/authorize` and `/oauth/error` are client pages.
2. Proxy every other path to the Rocket.Chat server, and the `/websocket` and `/sockjs` WebSockets. Rewrite the cookie
   domain to your host, so `rc_token` reaches avatars and downloads.
3. Give the page its runtime config before the entry runs, with at least `ROOT_URL` (your host) and
   `ROOT_URL_PATH_PREFIX`: a `<script type="application/json" id="rc-runtime-config">` block, which no
   Content-Security-Policy blocks, or `window.__meteor_runtime_config__` set by an external script (or an inline
   script the policy allows).

The standalone build builds full URLs from the page's own origin instead of `Site_Url`, so links keep going through
your proxy, and does not offer admins to change `Site_Url` to that origin. What the server-rendered page adds is missing: the title and metas, the theme variables, custom CSS, the
`Custom_Script_*` scripts and the new-version notice. Add what you need to your `index.html`.

`packages/ui-preview` does exactly this, with `vite preview` and a proxy, and is the reference setup.

## Development

`yarn dev` runs Vite in front of a local server, the server bundle built in watch mode. Vite fetches the page the server renders, adds its own entry, and
proxies the server routes, so the page matches production. With `RC_SERVER_URL` set, Vite serves the standalone
`index.html` against that server instead. See [getting-started.md](../getting-started.md).
