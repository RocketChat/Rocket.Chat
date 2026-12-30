import type http from 'node:http';

import { searchParamsOf } from '../../../http/fallbackUrl';

export const forceDownload = (req: http.IncomingMessage): boolean => {
	const query = searchParamsOf(req.url || '');

	return query.has('download') || query.get('contentDisposition') === 'attachment';
};

export const getContentDisposition = (req: http.IncomingMessage): string =>
	searchParamsOf(req.url || '').get('contentDisposition') === 'inline' ? 'inline' : 'attachment';
