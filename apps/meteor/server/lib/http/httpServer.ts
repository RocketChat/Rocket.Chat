import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

import { RESPONSE_ALREADY_SENT, createMiddlewareSlot, createNodeServer, createRootApp } from '@rocket.chat/http-router';
import type { HttpBindings } from '@rocket.chat/http-router';
import type { Context } from 'hono';
import { WebApp } from 'meteor/webapp';

import { listen } from './listening/listen';
import { takeSocketSettingsFromMeteorMain } from './listening/takeSocketSettingsFromMeteorMain';
import { closeIdleSocketsQuickly } from './socketTimeouts';

// trusts one reverse proxy in front of the server unless told otherwise
process.env.HTTP_FORWARDED_COUNT ||= '1';

const socketSettings = takeSocketSettingsFromMeteorMain(process.env);

/**
 * The root of every HTTP route the server answers. Requests no route claims are handed, untouched, to Meteor's webapp.
 */
export const httpApp = createRootApp();

const baseMiddlewares = createMiddlewareSlot();
httpApp.use(baseMiddlewares.middleware);

/**
 * Adds middlewares that run ahead of every route, including the routes registered before them.
 */
export const addBaseMiddlewares = baseMiddlewares.add;

type PageRoute = (c: Context<{ Bindings: HttpBindings }>) => Response | undefined;

let pageRoute: PageRoute = () => undefined;

/**
 * Sets what answers, after every route, the requests for the web client's page; it returns `undefined` for the others,
 * which go to Meteor.
 */
export const setPageRoute = (route: PageRoute): void => {
	pageRoute = route;
};

httpApp.notFound((c) => {
	const page = pageRoute(c);
	if (page) {
		return page;
	}
	// not through Meteor's own server, whose request listeners would reset the socket timeout set below
	WebApp.expressApp(c.env.incoming, c.env.outgoing);
	return RESPONSE_ALREADY_SENT;
});

/**
 * The server that owns the listening socket. Meteor still builds its own, but it never listens.
 */
export const httpServer = createNodeServer(httpApp);

// CI sets it above its proxy's idle timeout, so the proxy closes keep-alive connections before the server does (PR #41399)
const socketTimeout = parseInt(process.env.HTTP_SOCKET_TIMEOUT_MS ?? '', 10);
if (socketTimeout > 0) {
	httpServer.setTimeout(socketTimeout);
	httpServer.keepAliveTimeout = socketTimeout;
	httpServer.headersTimeout = socketTimeout + 1000;
} else {
	closeIdleSocketsQuickly(httpServer);
}

type UpgradeHandler = (req: IncomingMessage, socket: Duplex, head: Buffer) => boolean;

const upgradeHandlers: UpgradeHandler[] = [];

/**
 * Lets `handler` take over protocol upgrades: it returns `true` for the ones it serves. The rest go to Meteor.
 */
export const addUpgradeHandler = (handler: UpgradeHandler): void => {
	upgradeHandlers.push(handler);
};

httpServer.on('upgrade', (req, socket, head) => {
	if (upgradeHandlers.some((handler) => handler(req, socket, head))) {
		return;
	}
	WebApp.httpServer.emit('upgrade', req, socket, head);
});

WebApp.startListening = (_meteorHttpServer, _meteorListenOptions, cb) => {
	listen(httpServer, cb, { ...process.env, ...socketSettings });
};
