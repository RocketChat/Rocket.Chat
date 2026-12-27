import type * as http from 'node:http';
import stream from 'node:stream';
import zlib from 'node:zlib';

import type { IUpload } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import compression from 'compression';

import { UploadFS } from '../../../../ufs';
import { FileUploadClass, FileUpload } from '../lib/FileUpload';
import { getFileRange, setRangeHeaders } from '../lib/ranges';
import { getContentDisposition } from './helper';

const logger = new Logger('FileUpload');

const isCompressible = (file: IUpload, req: http.IncomingMessage, res: http.ServerResponse): boolean => {
	if (req.headers['x-no-compression']) {
		return false;
	}

	const headerType = res.getHeader?.('Content-Type');
	const rawType = file.type || (Array.isArray(headerType) ? (headerType[0] ?? '') : String(headerType ?? ''));
	const type = rawType.split(';')[0].trim().toLowerCase();
	// mime-db marks application/octet-stream as compressible, which would re-compress encrypted uploads
	if (!type || type === 'application/octet-stream') {
		return false;
	}

	return compression.filter(
		req as unknown as Parameters<typeof compression.filter>[0],
		{
			getHeader: (name: string) => (name.toLowerCase() === 'content-type' ? type : res.getHeader?.(name)),
		} as unknown as Parameters<typeof compression.filter>[1],
	);
};

// code from: https://github.com/jalik/jalik-ufs/blob/master/ufs-server.js#L310
const readFromGridFS = async function (
	storeName: string | undefined,
	fileId: string,
	file: IUpload,
	req: http.IncomingMessage,
	res: http.ServerResponse,
) {
	if (!storeName) {
		return;
	}

	res.setHeader('Accept-Ranges', 'bytes');

	const range = getFileRange(file, req);
	if (range) {
		setRangeHeaders(range, file, res);

		if (range.outOfRange) {
			return;
		}
	}

	const store = UploadFS.getStore(storeName);
	const rs = await store.getReadStream(fileId, file, range ? { start: range.start, end: range.stop } : undefined);
	const ws = new stream.PassThrough();

	stream.finished(res, () => rs.destroy());

	[rs, ws].forEach((stream) =>
		stream.on('error', (err) => {
			store.onReadError.call(store, err, fileId, file);
			res.end();
		}),
	);

	ws.on('close', () => {
		// Close output stream at the end
		ws.emit('end');
	});

	// Transform stream
	store.transformRead(rs, ws, fileId, file, req);

	if (range) {
		logger.debug('File upload extracting range');
		ws.pipe(res);
		return;
	}

	const accept: string =
		(Array.isArray(req.headers['accept-encoding']) ? req.headers['accept-encoding'][0] : req.headers['accept-encoding']) || '';

	if (isCompressible(file, req, res)) {
		if (accept.match(/\bgzip\b/)) {
			res.setHeader('Content-Encoding', 'gzip');
			res.removeHeader('Content-Length');
			res.writeHead(200);
			ws.pipe(zlib.createGzip()).pipe(res);
			return;
		}

		if (accept.match(/\bdeflate\b/)) {
			res.setHeader('Content-Encoding', 'deflate');
			res.removeHeader('Content-Length');
			res.writeHead(200);
			ws.pipe(zlib.createDeflate()).pipe(res);
			return;
		}
	}

	res.writeHead(200);
	ws.pipe(res);
};

const copyFromGridFS = async function (storeName: string | undefined, fileId: string, file: IUpload, out: stream.Writable) {
	if (!storeName) {
		return;
	}

	const store = UploadFS.getStore(storeName);
	const rs = await store.getReadStream(fileId, file);

	[rs, out].forEach((stream) =>
		stream.on('error', (err) => {
			store.onReadError.call(store, err, fileId, file);
			out.end();
		}),
	);

	rs.pipe(out);
};

FileUpload.configureUploadsStore('GridFS', 'GridFS:Uploads', {
	collectionName: 'rocketchat_uploads',
});

FileUpload.configureUploadsStore('GridFS', 'GridFS:UserDataFiles', {
	collectionName: 'rocketchat_userDataFiles',
});

FileUpload.configureUploadsStore('GridFS', 'GridFS:Avatars', {
	collectionName: 'rocketchat_avatars',
});

new FileUploadClass({
	name: 'GridFS:Uploads',

	async get(file, req, res) {
		file = FileUpload.addExtensionTo(file);

		res.setHeader('Content-Disposition', `${getContentDisposition(req)}; filename*=UTF-8''${encodeURIComponent(file.name || '')}`);
		if (file.uploadedAt) {
			res.setHeader('Last-Modified', file.uploadedAt.toUTCString());
		}
		res.setHeader('Content-Type', file.type || 'application/octet-stream');
		res.setHeader('Content-Length', file.size || 0);

		await readFromGridFS(file.store, file._id, file, req, res);
	},

	async copy(file, out) {
		await copyFromGridFS(file.store, file._id, file, out);
	},
});

new FileUploadClass({
	name: 'GridFS:UserDataFiles',

	async get(file, req, res) {
		file = FileUpload.addExtensionTo(file);

		res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name || '')}`);
		if (file.uploadedAt) {
			res.setHeader('Last-Modified', file.uploadedAt.toUTCString());
		}
		res.setHeader('Content-Type', file.type || '');
		res.setHeader('Content-Length', file.size || 0);

		await readFromGridFS(file.store, file._id, file, req, res);
	},

	async copy(file, out) {
		await copyFromGridFS(file.store, file._id, file, out);
	},
});

new FileUploadClass({
	name: 'GridFS:Avatars',

	async get(file, req, res) {
		file = FileUpload.addExtensionTo(file);

		await readFromGridFS(file.store, file._id, file, req, res);
	},

	async copy(file, out) {
		await copyFromGridFS(file.store, file._id, file, out);
	},
});
