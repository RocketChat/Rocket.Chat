# HTTP server

The Rocket.Chat server answers HTTP on a server of its own, not on Meteor's. Meteor's `webapp` still builds its
server but never binds it: our server owns the listening socket and hands Meteor only what it does not route itself.
This page explains how a request finds its handler and where to add a new one. The decision is recorded in
[ADR 0010](../adr/0010-own-http-server-in-front-of-meteor.md).

## How a request is answered

The server (`apps/meteor/server/lib/http/httpServer.ts`) is a Node `http.Server` answered by a root Hono app,
`httpApp`. Meteor still parses `PORT`, `BIND_IP` and `UNIX_SOCKET_PATH`; overriding `WebApp.startListening`, a hook
Meteor documents as overridable, makes our server listen with those options instead of Meteor's.

Every request goes through three stages:

1. **Base middlewares** run first, for every request, whoever answers it: the response compressor (see
   [Compression](#compression)), the Force_SSL redirect, the `X-Instance-ID` header, and the security headers with the
   Content-Security-Policy. They work on the Node response, so they reach the pages and files Meteor still serves as
   well as our routes.
2. **Routes on the root app:**
   - the REST API (`/api`), the incoming webhooks (`/hooks`) and the federation routes, as routers mounted directly
     on the root app;
   - the health probes (`/health`, `/livez`, `/readyz`), `/_timesync`, `/theme.css`, and the OAuth and MCP
     `.well-known` metadata, as plain Hono routes;
   - Express apps, each under the paths it serves: passport (`/oauth/*`, `/_oauth/*`), the OAuth2 server
     (`/oauth/*` under the path prefix, after passport), the Apps-Engine HTTP API (`/api/apps/private/*`,
     `/api/apps/public/*`) and UiKit interactions (`/api/apps/ui.interaction/*`);
   - the DDP endpoints' non-websocket answers (see [DDP sessions](ddp-sessions.md));
   - the file handlers, under the path prefix: avatars, uploads, `/file-decrypt/`, `/data-export/`, custom emoji and
     sounds, `/assets/`, RNNoise, `/i18n/`, `/robots.txt` (also at the root) and the page's injected script and
     stylesheet. Their answers carry the CORS header and the cache version reset that Meteor's static files give the
     fallback's. The default file of an asset with none uploaded is handed on to Meteor's static files.
3. **Meteor's app** gets every request no route answered, untouched. That is still most of the product's pages and
   files: the client page, `public/`, `/bundle/`, the browser check, livechat, SAML, CAS and every
   other `WebApp.connectHandlers` site. Meteor strips the `ROOT_URL` path prefix and serves its static files before
   those handlers run, as it always did.

WebSocket upgrades take a separate path: a handler registered with `addUpgradeHandler` may claim an upgrade, and the
DDP server claims its endpoints. Any other upgrade goes to Meteor's server.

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

- **Idle sockets:** `HTTP_SOCKET_TIMEOUT_MS`, when set, is the socket and keep-alive timeout, so it can be put above a
  proxy's idle timeout. Otherwise the server keeps Meteor's behavior: a 5 second idle timeout that Meteor's own
  per-request adjustment extends for long requests.
- **Malformed requests** get Node's answer, `400 Bad Request` (`431` for oversized headers, `408` on a request
  timeout), instead of a dropped connection, so a load balancer can tell them apart from a failing server.
- **Client address:** `HTTP_FORWARDED_COUNT` decides which `X-Forwarded-For` entry is the client for REST (the
  `remoteAddress` middleware) and DDP sessions. With more entries than the count, the one that many hops from the end
  is used. The Express apps keep their own `trust proxy` setting: passport trusts one proxy, the OAuth2 server
  `HTTP_FORWARDED_COUNT`.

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
