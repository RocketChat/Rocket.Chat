import type { IMessage, AtLeast } from '@rocket.chat/core-typings';

import { getMessageUrlRegex } from '../../../lib/getMessageUrlRegex';
import { settings } from '../../settings';
import { Markdown } from '../messaging/markdown';
import { extractUrlsFromMessageAST } from './extractUrlsFromMessageAST';

const isIgnored = (url: string, previewUrls: string[] | undefined, ignoredPreviewUrls: string[] | undefined, siteUrl: string) =>
	ignoredPreviewUrls?.includes(url) || (previewUrls && !previewUrls.includes(url) && !url.includes(siteUrl));

const prepareUrls = (urls: string[], previewUrls?: string[], ignoredPreviewUrls?: string[]) => {
	const siteUrl = settings.get<string>('Site_Url');
	return [...new Set(urls)].map((url) => ({
		url,
		meta: {},
		...(isIgnored(url, previewUrls, ignoredPreviewUrls, siteUrl) && { ignoreParse: true }),
	}));
};

export const parseUrlsInMessage = (
	message: AtLeast<IMessage, 'msg' | 'md'> & {
		parseUrls?: boolean;
	},
	previewUrls?: string[],
	ignoredPreviewUrls?: string[],
) => {
	// Also extract URLs from message blocks if they exist
	if (message.md) {
		const astUrls = extractUrlsFromMessageAST(message.md);
		return prepareUrls(astUrls, previewUrls, ignoredPreviewUrls);
	}

	// TODO: remove this after make the parser official
	// Parse the message to extract URLs from links without schema
	// The message parser converts links like "github.com" to proper links with "//" prefix
	const result = Markdown.code({
		html: message.msg,
		msg: message.msg,
	});
	const htmlUrls = result.html?.match(getMessageUrlRegex()) || [];
	return prepareUrls(htmlUrls, previewUrls, ignoredPreviewUrls);
};
