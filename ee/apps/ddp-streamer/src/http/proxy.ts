import type { IncomingMessage, RequestOptions, ServerResponse } from 'http';
import http from 'http';

import type polka from 'polka';

const isProdEnv = process.env.NODE_ENV === 'production';

const skipProxyPaths = [/^\/sockjs\/info\?cb=/, /^\/health/];

export function proxy(): (req: IncomingMessage, res: ServerResponse, next: polka.Next) => void {
	if (isProdEnv) {
		return (_req, _res, next) => next();
	}

	return (req, res, next) => {
		if (skipProxyPaths.some((regex) => regex.test(req.url || ''))) {
			return next();
		}

		req.pause();

		const options: RequestOptions = {
			hostname: 'localhost',
			port: 3000,
			path: req.url || '/',
			method: req.method,
			headers: req.headers,
			agent: false,
		};

		const connector = http.request(options, function (serverResponse) {
			serverResponse.pause();
			if (serverResponse.statusCode) {
				res.writeHead(serverResponse.statusCode, serverResponse.headers);
			}
			serverResponse.pipe(res);
			serverResponse.resume();
		});
		req.pipe(connector);
		req.resume();
	};
}
