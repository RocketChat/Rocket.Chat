import type { IncomingMessage, ServerResponse } from 'node:http';

import { mountNodeHandler } from '@rocket.chat/http-router';
import { EmojiCustom } from '@rocket.chat/models';
import _ from 'underscore';

import { settings } from '../../../../settings';
import { setStaticFilesHeaders } from '../../../cors/cors';
import { httpApp } from '../../../http/httpServer';
import { SystemLogger } from '../../../logger/system';
import { getRootUrlPathPrefix } from '../../../rootUrl';
import { RocketChatFile } from '../../file';

type RocketChatFileStore = InstanceType<(typeof RocketChatFile)['GridFS' | 'FileSystem']>;

export let RocketChatFileEmojiCustomInstance: RocketChatFileStore;

const writeSvgFallback = (res: ServerResponse, req: IncomingMessage) => {
	res.setHeader('Content-Type', 'image/svg+xml');
	res.setHeader('Cache-Control', 'public, max-age=0');
	res.setHeader('Expires', '-1');
	res.setHeader('Last-Modified', 'Thu, 01 Jan 2015 00:00:00 GMT');

	const reqModifiedHeader = req.headers['if-modified-since'];
	if (reqModifiedHeader != null) {
		if (reqModifiedHeader === 'Thu, 01 Jan 2015 00:00:00 GMT') {
			res.writeHead(304);
			res.end();
			return;
		}
	}

	const color = '#000';
	const initials = '?';

	const svg = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" pointer-events="none" width="50" height="50" style="width: 50px; height: 50px; background-color: ${color};">
	<text text-anchor="middle" y="50%" x="50%" dy="0.36em" pointer-events="auto" fill="#ffffff" font-family="Helvetica, Arial, Lucida Grande, sans-serif" style="font-weight: 400; font-size: 28px;">
		${initials}
	</text>
</svg>`;

	res.write(svg);
	res.end();
};

const initializeEmojiCustomStorage = () => {
	let storeType: 'GridFS' | 'FileSystem' = 'GridFS';

	if (settings.get('EmojiUpload_Storage_Type')) {
		storeType = settings.get<'GridFS' | 'FileSystem'>('EmojiUpload_Storage_Type');
	}

	const RocketChatStore = RocketChatFile[storeType];

	if (RocketChatStore == null) {
		throw new Error(`Invalid RocketChatStore type [${storeType}]`);
	}

	SystemLogger.info({
		msg: 'Using custom emoji storage',
		storeType,
	});

	let path = '~/uploads';
	const customPath = settings.get<string | undefined>('EmojiUpload_FileSystemPath');
	if (customPath != null && customPath.trim() !== '') {
		path = customPath;
	}

	RocketChatFileEmojiCustomInstance = new RocketChatStore({
		name: 'custom_emoji',
		absolutePath: path,
	});
};

const serveCustomEmoji = async (req: IncomingMessage, res: ServerResponse) => {
	setStaticFilesHeaders(req, res);

	const params = { emoji: decodeURIComponent((req.url ?? '').replace(/^\//, '').replace(/\?.*$/, '')) };

	if (_.isEmpty(params.emoji)) {
		res.writeHead(403);
		res.write('Forbidden');
		res.end();
		return;
	}

	res.setHeader('Content-Disposition', 'inline');

	const emoji = await EmojiCustom.findOneByName(params.emoji.split('.')[0], { projection: { _id: 1 } });

	if (!emoji) {
		return writeSvgFallback(res, req);
	}

	const file = await RocketChatFileEmojiCustomInstance.getFileWithReadStream(encodeURIComponent(params.emoji));

	if (!file) {
		// use code from username initials renderer until file upload is complete
		return writeSvgFallback(res, req);
	}

	const fileUploadDate = 'uploadDate' in file && file.uploadDate != null ? file.uploadDate.toUTCString() : undefined;

	const reqModifiedHeader = req.headers['if-modified-since'];
	if (reqModifiedHeader != null && reqModifiedHeader === fileUploadDate) {
		res.setHeader('Last-Modified', reqModifiedHeader);
		res.writeHead(304);
		res.end();
		return;
	}

	res.setHeader('Cache-Control', 'public, max-age=31536000');
	res.setHeader('Last-Modified', fileUploadDate || new Date().toUTCString());
	res.setHeader('Content-Length', file.length);

	if (/^svg$/i.test(params.emoji.split('.').pop() ?? '')) {
		res.setHeader('Content-Type', 'image/svg+xml');
	} else if (/^png$/i.test(params.emoji.split('.').pop() ?? '')) {
		res.setHeader('Content-Type', 'image/png');
	} else {
		res.setHeader('Content-Type', 'image/jpeg');
	}

	file.readStream.pipe(res);
};

mountNodeHandler(httpApp, serveCustomEmoji, { prefix: getRootUrlPathPrefix(), path: '/emoji-custom' });

settings.watchMultiple(['EmojiUpload_Storage_Type', 'EmojiUpload_FileSystemPath'], initializeEmojiCustomStorage);
