import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import type { MultipartUploadHandler as MultipartUploadHandlerClass } from './MultipartUploadHandler';

const boundary = '----RocketChatTestBoundary';

const createRequest = (disposition: string, contentType: string): Request =>
	new Request('http://localhost/upload', {
		method: 'POST',
		headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
		body: [`--${boundary}`, disposition, `Content-Type: ${contentType}`, '', 'content', `--${boundary}--`, ''].join('\r\n'),
	});

describe('MultipartUploadHandler.parseRequest', () => {
	let MultipartUploadHandler: typeof MultipartUploadHandlerClass;
	const tempFiles: string[] = [];

	before(async () => {
		mock.module('../../ufs', {
			namedExports: {
				UploadFS: {
					getTempFilePath: (fileId: string) => {
						const path = join(tmpdir(), `multipart-upload-handler-${fileId}`);
						tempFiles.push(path);
						return path;
					},
				},
			},
		});

		({ MultipartUploadHandler } = await import('./MultipartUploadHandler'));
	});

	after(async () => {
		mock.restoreAll();
		await Promise.all(tempFiles.map((path) => fs.rm(path, { force: true })));
	});

	it('should keep the filename the client sent', async () => {
		const { file } = await MultipartUploadHandler.parseRequest(
			createRequest('Content-Disposition: form-data; name="file"; filename="report.pdf"', 'application/pdf'),
			{ field: 'file' },
		);

		expect(file?.filename).to.equal('report.pdf');
	});

	it('should generate a filename when the client sent none', async () => {
		const { file } = await MultipartUploadHandler.parseRequest(
			createRequest('Content-Disposition: form-data; name="file"', 'application/octet-stream'),
			{ field: 'file' },
		);

		expect(file?.filename).to.match(/^\w+\.bin$/);
		expect(file?.mimetype).to.equal('application/octet-stream');
		expect(file?.size).to.equal('content'.length);
	});
});
