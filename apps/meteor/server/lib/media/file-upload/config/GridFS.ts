import type * as http from 'node:http';
import stream from 'node:stream';
import zlib from 'node:zlib';

import type { IUpload } from '@rocket.chat/core-typings';
import Negotiator from 'negotiator';

import { UploadFS } from '../../../../ufs';
import { negotiateEncoding } from '../../../http/compression';
import { FileUploadClass, FileUpload } from '../lib/FileUpload';
import { getFileRange, setRangeHeaders } from '../lib/ranges';
import { getContentDisposition } from './helper';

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
	res.appendHeader('Vary', 'Accept-Encoding');

	// Byte offsets refer to the stored representation. If identity is refused, serve the full encoded file instead.
	const acceptsIdentity = new Negotiator(req).encoding(['identity']) === 'identity';
	const encoding = acceptsIdentity ? undefined : negotiateEncoding(req);
	if (encoding === 'identity' || (encoding && req.headers['x-no-compression'])) {
		res.removeHeader('Content-Length');
		res.writeHead(406);
		res.end();
		return;
	}

	const range = acceptsIdentity ? getFileRange(file, req) : undefined;
	// The shared compressor treats octet-stream (including encrypted uploads) as compressible.
	if (range || /^application\/octet-stream\s*(;|$)/i.test(String(res.getHeader('Content-Type') ?? ''))) {
		res.appendHeader('Cache-Control', 'no-transform');
	}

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

	// Transform stream
	store.transformRead(rs, ws, fileId, file, req);

	// Let the HTTP middleware handle normal compression, including MIME types and the size threshold.
	if (encoding) {
		res.setHeader('Content-Encoding', encoding);
		res.removeHeader('Content-Length');
		stream.pipeline(ws, encoding === 'gzip' ? zlib.createGzip() : zlib.createDeflate(), res, (err) => {
			if (err && err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
				store.onReadError.call(store, err, fileId, file);
			}
		});
		return;
	}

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
