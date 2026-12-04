import type { IncomingMessage, ServerResponse } from 'node:http';

import { nodeHandler } from '@rocket.chat/http-router';
import compression from 'compression';
import Negotiator from 'negotiator';

type NodeRequestHandler = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void;

type ExpressLayer = { name: string; handle: NodeRequestHandler };

/**
 * The encoding to answer `req` with: the client's best of gzip, deflate and identity, except that a client that
 * prefers deflate but accepts gzip gets the better of gzip and identity. Never Brotli.
 */
export const negotiateEncoding = (req: Pick<IncomingMessage, 'headers'>): 'gzip' | 'deflate' | 'identity' => {
	const negotiator = new Negotiator(req);
	const [best] = negotiator.encodings(['gzip', 'deflate', 'identity']);
	if (best === 'deflate' && negotiator.encodings(['gzip']).length > 0) {
		return negotiator.encodings(['gzip', 'identity'])[0] === 'gzip' ? 'gzip' : 'identity';
	}
	return best === 'gzip' || best === 'deflate' ? best : 'identity';
};

const isEventStream = (res: ServerResponse): boolean => /^text\/event-stream\s*(;|$)/i.test(String(res.getHeader('Content-Type') ?? ''));

const compressor = compression({
	filter: (req, res) => !req.headers['x-no-compression'] && !isEventStream(res) && compression.filter(req, res),
}) as unknown as (req: Pick<IncomingMessage, 'method' | 'headers'>, res: ServerResponse, next: (err?: unknown) => void) => void;

/**
 * Compresses a response of a compressible type for a client that accepts gzip or deflate, unless the request sends
 * `x-no-compression`. A body under 1 KB stays as it is when its size is known before the headers are sent. Event
 * streams are sent as they are written.
 */
export const compressResponses = nodeHandler((req, res, next) => {
	// the compressor picks Brotli for a client that ranks it at least as high as gzip, so it only sees the encoding chosen here
	compressor({ method: req.method, headers: { ...req.headers, 'accept-encoding': negotiateEncoding(req) } }, res, next);
});

/**
 * Turns off the compressor of Meteor's app, so that `compressResponses` is the only one. Throws when Meteor's app has
 * no compressor to turn off.
 */
export const leaveCompressionToRootApp = (meteorApp: object): void => {
	// Meteor's app is an Express 5 app; the Express types the server compiles against are version 4's
	const { stack } = (meteorApp as { router: { stack: ExpressLayer[] } }).router;
	const layer = stack.find(({ name }) => name === 'compression');
	if (!layer) {
		throw new Error("Meteor's app has no compression middleware to turn off");
	}

	layer.handle = (_req, _res, next) => next();
};
