import crypto from 'node:crypto';

import { nodeHandler } from '@rocket.chat/http-router';
import { Settings } from '@rocket.chat/models';

import { settings } from '..';
import { nodeLoggerMiddleware } from '../../api/v1/middlewares/logger';
import { httpApp } from '../../lib/http/httpServer';
import { HttpLogger } from '../../lib/logger/http';
import { getRootUrlPathPrefix } from '../../lib/rootUrl';
import { addStyle } from '../../lib/ui-master/inject';

settings.watch('theme-custom-css', (value) => {
	if (!value || typeof value !== 'string') {
		addStyle('css-theme', '');
		return;
	}
	addStyle('css-theme', value);
});

// TODO: Add a migration to remove this setting from the database
export const removeLegacyThemeSettings = async (): Promise<void> => {
	await Settings.deleteMany({ _id: /theme-color/ });
	await Settings.deleteOne({ _id: /theme-font/ });
	await Settings.deleteOne({ _id: 'css' });
};

httpApp.all(`${getRootUrlPathPrefix()}/theme.css`, nodeHandler(nodeLoggerMiddleware(HttpLogger)), (c) => {
	const style = settings.get('theme-custom-css');
	if (typeof style !== 'string') {
		throw new Error('Invalid theme-custom-css setting');
	}

	return c.body(style, 200, {
		'Content-Type': 'text/css; charset=UTF-8',
		'ETag': `"${crypto.createHash('sha1').update(style).digest('hex')}"`,
	});
});
