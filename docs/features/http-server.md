# HTTP server

The Rocket.Chat server answers HTTP on a server of its own, not on Meteor's. Meteor's `webapp` still builds its
server but never binds it: our server owns the listening socket and hands Meteor only what it does not route itself.
This page explains how a request finds its handler and where to add a new one. The decision is recorded in
[ADR 0010](../adr/0010-own-http-server-in-front-of-meteor.md).

## How a request is answered

The server (`apps/meteor/server/lib/http/httpServer.ts`) is a Node `http.Server` answered by a root Hono app,
`httpApp`. It listens when Meteor's boot calls `WebApp.startListening`, a hook Meteor documents as overridable, on
the address it reads from the environment itself (see [Connection handling](#connection-handling)).

Every request goes through three stages:

1. **Base middlewares** run first, for every request, whoever answers it: the response compressor (see
   [Compression](#compression)), the Force_SSL redirect, the `X-Instance-ID` header, and the security headers with the
   Content-Security-Policy. They work on the Node response, so they reach the answers Meteor still gives as well as
   our routes.
2. **Routes on the root app:**
   - the REST API (`/api`), the incoming webhooks (`/hooks`) and the federation routes, as routers mounted directly
     on the root app;
   - the health probes (`/health`, `/livez`, `/readyz`), `/_timesync`, `/theme.css`, and the OAuth and MCP
     `.well-known` metadata, as plain Hono routes;
   - Express apps, each under the paths it serves: passport (`/oauth/*`, `/_oauth/*`), the OAuth2 server
     (`/oauth/*` under the path prefix, after passport), the Apps-Engine HTTP API (`/api/apps/private/*`,
     `/api/apps/public/*`), UiKit interactions (`/api/apps/ui.interaction/*`), and, under the path prefix, request
     seats (`/requestSeats/*`, `/links/manage-subscription/*`), the swagger page (`/api-docs/*`) and SAML
     (`/_saml/*`), which answers only with the `saml-enterprise` module;
   - the CAS ticket callback (`/_cas/*`), under the path prefix. It and SAML answer 404 for any path under them they
     do not serve, so those paths never reach Meteor or the page;
   - the DDP endpoints' non-websocket answers (see [DDP sessions](ddp-sessions.md));
   - the file handlers, under the path prefix: avatars, uploads, `/file-decrypt/`, `/data-export/`, custom emoji and
     sounds, `/assets/`, RNNoise, `/i18n/`, `/robots.txt` (also at the root) and the page's injected script and
     stylesheet. Their answers carry the CORS header and the cache version reset that Meteor's static files give the
     fallback's;
   - the web client's files (`GET` and `HEAD`, under the path prefix, and `/favicon.ico` also at the root), after the
     routes above (see [Client files](#client-files)). The default file of an asset with none uploaded is answered the same way;
   - the livechat widget's page (`/livechat`), under the path prefix;
   - the web client's page, for a `GET` or `HEAD` under the path prefix that no route answered, from the app's
     not-found handler, after the browser check (see [Web client hosting](web-client-hosting.md)). As in Meteor,
     `/favicon.ico`, `/robots.txt` and `/voice-call-popup.html` are never the page.
3. **Meteor's app** gets every request no route answered, untouched: the requests with another method, and
   the paths outside the path prefix. Meteor strips the `ROOT_URL` path prefix before those
   handlers run, as it always did.

WebSocket upgrades take a separate path: a handler registered with `addUpgradeHandler` may claim an upgrade, and the
DDP server claims its endpoints. Any other upgrade goes to Meteor's server.

## Client files

The root app serves the web client's files with the `serve-static` package (`server/lib/http/clientFiles.ts`):
`apps/meteor/_public/` and the Vite chunks under `/bundle/`, under the path prefix, and `/favicon.ico` also at the root.
They come from `bundle/programs/client` in a server bundle and from `apps/meteor/_public` under `yarn dev`, whose dev
server proxies `/assets` to the server. At startup the server lists that directory. Only a file on the list, with the
exact case, is served; dotfiles and files behind a link to a directory are not. Any other path outside `/bundle/` goes
on to the next route, which ends at the client page.

A hit under `/bundle/` gets `Cache-Control: public, max-age=31536000, immutable`, and a miss there is a 404 with
`no-cache`, so a chunk missing from the build fails to load instead of being cached as the page.
## Adding a route

- **A Hono handler:** register it on `httpApp` (`httpApp.get(path, handler)`). This is the default for new code.
- **A `Router` from `@rocket.chat/http-router`:** `mountRouter(httpApp, router)` answers every request under the
  router's base. A router can be mounted after the server has started answering requests, which the federation routes
  rely on once a license allows them.
- **An existing Express or connect app:** `httpApp.use('<path>/*', nodeHandler(app))`. A request the app hands on with
  `next()` continues to the routes after it. Mount it only under the paths it serves, and before any router whose base
  covers them, since a router answers everything under its base.
- **A handler moved off `WebApp.connectHandlers`:** one that only builds a body and sends it becomes a Hono handler,
  with the path prefix in its registered path, as `/theme.css` does. One that needs the Node `req` and `res`, such as
  a handler that passes them to the upload stores, or an Express app, is mounted with `mountNodeHandler`:
  - `mountNodeHandler(httpApp, handler, { prefix, path })` for a handler that was mounted at a path, with that path;
    it sees `req.url` relative to `path`, as it did on the fallback;
  - `mountNodeHandler(httpApp, app, { prefix, paths })` for an Express app that declares its own routes, with the
    paths those routes live under; it sees them in `req.url`.

  Either answers only under the prefix, and sees `req.url` without it and `req.originalUrl` as received. A request it
  hands on continues with its URL unchanged. A throw, a rejected promise or an error passed to `next` gets an HTML
  error page unless the response has started. What a mounted handler does not get, unlike on the fallback:
  - `req.query` and `req.cookies`: a handler that reads them parses them itself;
  - Express's additions to `req` and `res` (`res.send`, `res.status`, `res.json`, `res.redirect`, `req.get`,
    `req.ip`, `req.baseUrl`), unless it is an Express app itself;
  - a mount path matched in another case: the fallback served `/AVATAR/ROOM/x` from `/avatar/room/`, a mounted
    handler answers in the registered case only;
  - the error's stack on the error page when `NODE_ENV` is unset: Meteor counts an unset `NODE_ENV` as production,
    so the page shows only the status text;
  - the fallback's compression.
- **A header or check for every response:** `addBaseMiddlewares(...)`. It runs ahead of every route, including routes
  registered before it, so it does not depend on module evaluation order.
- **A `WebApp.connectHandlers` handler** still works and is reached through the fallback. Don't add new ones.

Routes on the root app see the request before Meteor strips the `ROOT_URL` path prefix, so each keeps the URL the
handler it replaced answered at. A route moved off `WebApp.connectHandlers`, which Meteor reached with the prefix
stripped, adds the prefix to its path, such as `/theme.css`, the OAuth2 server and the file handlers; so do the DDP
endpoints, as Meteor's did. A route that replaced a raw handler answers at the root, such as the REST API, webhooks and
health probes ([ADR 0009](../adr/0009-web-client-built-by-vite-served-by-the-server.md)). `/_timesync` answers at the
root as well: it reads a prefix global that is never set.

The Hono and Node plumbing (`createRootApp`, `createNodeServer`, `createMiddlewareSlot`, `mountRouter`, `nodeHandler`,
`mountNodeHandler`) lives in `@rocket.chat/http-router`: Meteor's bundler cannot load ESM-only packages or package
`exports` subpaths, such as `@hono/node-server` or `hono/router/trie-router`, from app code, while workspace packages
load through Node.

## Connection handling

- **Listening address:** with `UNIX_SOCKET_PATH`, the server listens on that unix socket file and ignores `PORT`. It
  replaces a socket file a previous run left there and refuses to start over any other kind of file, sets the mode in
  `UNIX_SOCKET_PERMISSIONS` and the group in `UNIX_SOCKET_GROUP`, and removes the file when the process exits. A mode
  that is not three octal digits or a group that does not exist stops the boot. Otherwise it listens on `PORT`, on the
  address in `BIND_IP`, and a `PORT` that is neither a number nor a pipe name stops the boot. Both stop with the
  messages Meteor gave.
- **Kept only to match Meteor's webapp**, in three forms, so each can be dropped alone:
  - a file of its own under `server/lib/http/listening/meteorCompat/`, with its test, removed with its one call:
    - `PORT` read as any JavaScript number: hexadecimal, exponent, surrounding spaces, and fractions that Node then
      rejects (`portNumber.ts`);
    - a Windows named pipe in `PORT`, such as `\\.\pipe\rocketchat` (`windowsNamedPipe.ts`);
    - a `cluster` worker listens on `<UNIX_SOCKET_PATH>.<name>.sock`, named after its `name` environment variable or
      its worker id (`clusterWorkerSocketPath.ts`);
    - when the user may not give the socket file its group, the server logs it and goes on
      (`socketGroupPermission.ts`);
    - the socket file is also removed on `SIGINT` and `SIGTERM` (`removeSocketFileOnSignals.ts`). Not on `SIGHUP`,
      after which the process keeps running: removing it there left the server unreachable;
  - a named constant, with its reason next to it:
    - an unset `PORT` listens on a random port, and an unset `BIND_IP` on every IPv4 address (`0.0.0.0`);
    - the error for a file that is not a socket at `UNIX_SOCKET_PATH` names `PORT`, word for word as Meteor's;
  - marked inline, where the order of the steps is decided: an invalid mode or group stops the boot only once the
    server is listening, and before the file's removal is registered, so the socket file stays behind.
- **Meteor's `main`, until the boot cutover:** Meteor's boot still runs `webapp`'s `main`, which reads the same
  variables and calls the server's `WebApp.startListening` override. While loading, the server takes
  `UNIX_SOCKET_PATH`, `UNIX_SOCKET_PERMISSIONS` and `UNIX_SOCKET_GROUP` out of the environment for itself
  (`listening/takeSocketSettingsFromMeteorMain.ts`), so `main` takes its `PORT` path, whose options the override
  ignores, and never touches the socket file: it would otherwise remove it on `SIGHUP`. With a socket path, a `PORT`
  that `main` would refuse (neither a number nor a pipe name) is taken out too, so it keeps being ignored as before.
  This piece goes away with Meteor's boot.
- **Idle sockets:** `HTTP_SOCKET_TIMEOUT_MS`, when set, is the socket and keep-alive timeout, so it can be put above a
  proxy's idle timeout. Otherwise a socket closes after 5 seconds without data, and gets 2 minutes while a request on
  it is being answered, the values Meteor's webapp used.
- **Malformed requests** get Node's answer, `400 Bad Request` (`431` for oversized headers, `408` on a request
  timeout), instead of a dropped connection, so a load balancer can tell them apart from a failing server.
- **Client address:** `HTTP_FORWARDED_COUNT` decides which `X-Forwarded-For` entry is the client for REST (the
  `remoteAddress` middleware) and DDP sessions. With more entries than the count, the one that many hops from the end
  is used. The server sets it to `1`, one reverse proxy, when it is unset or empty; until the boot cutover the
  `rocketchat:mongo-config` Meteor package does the same, earlier. The Express apps keep their own `trust proxy`
  setting: passport trusts one proxy, the OAuth2 server `HTTP_FORWARDED_COUNT`.

## Compression

One compressor, the `compression` package, runs as the first base middleware, so it covers every response the same
way: Hono routes, Express apps, handlers that write to the Node response, and Meteor's fallback. It keeps the rules
Meteor's compressor applied:

- the client's best of gzip, deflate and identity, except that a client that prefers deflate but accepts gzip gets
  the better of gzip and identity; never Brotli, which the package would otherwise pick for a client that ranks it at
  least as high as gzip;
- only a `Content-Type` the package considers compressible, and only a body of 1 KB or more. The size is known when
  the response sets `Content-Length` or is written in one call before its headers go out; any other body is
  compressed whatever its size;
- never for a request with an `x-no-compression` header, a `HEAD` request, a response with
  `Cache-Control: no-transform`, or one that already has a `Content-Encoding`. That last rule keeps GridFS uploads,
  which gzip themselves, from being compressed twice;
- `Vary: Accept-Encoding` on every response of a compressible type, compressed or not, unless the request sent
  `x-no-compression` or the response is `no-transform`;
- a `304` or `204` that names a compressible type and sends its headers before its (empty) body gets the
  `Content-Encoding` of the encoding chosen for the client, none for identity, and no body, as it did from Meteor's
  compressor.

One rule is added: `text/event-stream` is never compressed, since the compressor would hold events back until it has
enough to send.

A writer that waits for `drain` once, as Hono's server does for each chunk of a streamed body, leaves no listener
behind. The package sends `drain` listeners to its zlib stream but did not remove them from there, so a large body
piled them up until Node warned about a leak. A Yarn patch applies the upstream fix,
[expressjs/compression#153](https://github.com/expressjs/compression/pull/153), with the `close` listener 1.8.2 added
registered the same way; drop it once a release includes the fix.

The compressor releases its zlib stream when the client leaves before the response ends. Meteor's copy of the package
did not, and the responses of the fallback now go through this one instead.

Meteor's own compressor is turned off, since every request Meteor's app receives comes through the root app: with two
compressors, the outer one cannot measure the body and compresses even small ones. Turning it off depends on Meteor's
`webapp` adding a middleware named `compression` to its app; if that middleware is missing, the server fails to
start. The `skipCompressionWithContentLength` setting of Meteor's `webapp` package has no effect.

Two consequences of a single compressor in front of everything:

- responses answered by handlers on `WebApp.rawConnectHandlers`, which ran ahead of Meteor's compressor, are
  compressed too. Nothing in this repository registers one;
- when a handler fails in the middle of a compressed response, what the compressor still holds is never sent, so the
  client receives less of the body than the handler wrote.

## Deployment

The production bundle only ships the third-party dependencies listed in `apps/meteor/package.json`. A workspace
package the server loads, such as `@rocket.chat/http-router` or `@rocket.chat/ddp-server`, has its own dependencies
repeated there; otherwise the container fails at startup with `MODULE_NOT_FOUND`. `yarn dev` does not show this,
because it loads packages from the hoisted root `node_modules`.
