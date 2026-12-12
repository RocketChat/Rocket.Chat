import type { IncomingMessage, ServerResponse } from 'node:http';

import { mountNodeHandler } from '@rocket.chat/http-router';
import { Uploads } from '@rocket.chat/models';

import { FileUpload } from './FileUpload';
import { setStaticFilesHeaders } from '../../../cors/cors';
import { httpApp } from '../../../http/httpServer';
import { SystemLogger } from '../../../logger/system';
import { getRootUrlPathPrefix } from '../../../rootUrl';

const hasReplyWithRedirectUrlParam = (req: IncomingMessage) => {
	if (!req.url) {
		return false;
	}
	const [, params] = req.url.split('?');
	if (!params) {
		return false;
	}
	const searchParams = new URLSearchParams(params);
	const replyWithRedirectUrl = searchParams.get('replyWithRedirectUrl');
	return replyWithRedirectUrl === 'true' || replyWithRedirectUrl === '1';
};

const serveUpload = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
	setStaticFilesHeaders(req, res);

	const match = /^\/([^/]+)\/(.*)/.exec(req.url || '');

	if (match?.[1]) {
		const file = await Uploads.findOneById(match[1]);

		if (file) {
			if (!(await FileUpload.requestCanAccessFiles(req, file))) {
				res.writeHead(403);
				res.end();
				return;
			}

			if (hasReplyWithRedirectUrlParam(req)) {
				if (!file.store) {
					res.writeHead(404);
					res.end();
					return;
				}
				const store = FileUpload.getStoreByName(file.store);
				let url: string | false = false;
				let expiryTimespan: number | null = null;
				try {
					url = await store.getStore().getRedirectURL(file, false);
					expiryTimespan = await store.getStore().getUrlExpiryTimeSpan();
				} catch (err) {
					SystemLogger.debug({ err });
				}
				return FileUpload.respondWithRedirectUrlInfo(url, file, req, res, expiryTimespan);
			}

			res.setHeader('Content-Security-Policy', "default-src 'none'");
			res.setHeader('Cache-Control', 'max-age=31536000');
			await FileUpload.get(file, req, res, next);
			return;
		}
	}

	res.writeHead(404);
	res.end();
};

mountNodeHandler(httpApp, serveUpload, { prefix: getRootUrlPathPrefix(), path: FileUpload.getPath() });
