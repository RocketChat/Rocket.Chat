import { Headers } from 'node-fetch';

import type { ExtendedFetchOptions, FetchOptions, OriginalFetchOptions } from './types';

const jsonParser = (options: ExtendedFetchOptions) => {
	if (!options) {
		return {};
	}

	try {
		if (typeof options.body === 'object' && !Buffer.isBuffer(options.body)) {
			options.body = JSON.stringify(options.body);
			const headers = new Headers(options.headers);
			headers.set('content-type', 'application/json');
			options.headers = headers;
		}
	} catch (e) {
		// Body is not JSON, do nothing
	}

	return options as FetchOptions;
};

const urlencodedParser = (options: ExtendedFetchOptions) => {
	return options as FetchOptions;
};

const getParser = (contentTypeHeader?: string): ((options: ExtendedFetchOptions) => FetchOptions) => {
	switch (contentTypeHeader) {
		case 'application/json':
			return jsonParser;
		case 'application/x-www-form-urlencoded':
			return urlencodedParser;
		default:
			return jsonParser;
	}
};

export function parseRequestOptions(options?: ExtendedFetchOptions): OriginalFetchOptions {
	if (!options) {
		return {};
	}

	const contentTypeHeader = new Headers(options.headers).get('content-type');
	const mediaType = contentTypeHeader?.split(';')[0]?.trim().toLowerCase();

	if (
		mediaType === 'application/x-www-form-urlencoded' &&
		contentTypeHeader?.includes(';') &&
		options.body !== null &&
		typeof options.body === 'object' &&
		(Object.getPrototypeOf(options.body) === Object.prototype || Object.getPrototypeOf(options.body) === null)
	) {
		return jsonParser(options);
	}

	return getParser(mediaType)(options);
}
