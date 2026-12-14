import { describe, it } from 'node:test';

import { expect } from 'chai';

import { toToolContent } from './toolContent';

const getFile = { path: '/api/v1/rooms.getFile' };
const base64 = (value: string | Buffer): string => Buffer.from(value).toString('base64');

const fileBody = (type: string | undefined, content: string) => ({
	success: true,
	file: {
		_id: 'file-id',
		name: 'file',
		...(type && { type }),
		size: 4,
		rid: 'room-id',
		url: 'https://chat.example/file-upload/file-id/file',
	},
	content,
});

describe('toToolContent', () => {
	it('returns the JSON of a response from any other route', () => {
		const body = { message: { _id: 'message-id' } };

		expect(toToolContent({ path: '/api/v1/chat.getMessage' }, true, body)).to.deep.equal([{ type: 'text', text: JSON.stringify(body) }]);
	});

	it('returns the JSON of a failed file response', () => {
		const body = { success: false, error: 'The file is too large.' };

		expect(toToolContent(getFile, false, body)).to.deep.equal([{ type: 'text', text: JSON.stringify(body) }]);
	});

	it('returns an image as an image, after its details', () => {
		const body = fileBody('image/png', base64('png!'));

		expect(toToolContent(getFile, true, body)).to.deep.equal([
			{ type: 'text', text: JSON.stringify({ file: body.file }) },
			{ type: 'image', data: body.content, mimeType: 'image/png' },
		]);
	});

	it('returns a text file as its text, after its details', () => {
		const body = fileBody('text/markdown', base64('# Notes ✓'));

		expect(toToolContent(getFile, true, body)).to.deep.equal([
			{ type: 'text', text: JSON.stringify({ file: body.file }) },
			{ type: 'text', text: '# Notes ✓' },
		]);
	});

	it('reads the media type without its parameters and in any case', () => {
		const body = fileBody('Application/JSON; charset=utf-8', base64('{}'));

		expect(toToolContent(getFile, true, body)[1]).to.deep.equal({ type: 'text', text: '{}' });
	});

	it('returns a text file that is not valid UTF-8 as a resource', () => {
		const body = fileBody('text/plain', base64(Buffer.from([0xff, 0xfe, 0x00, 0x41])));

		expect(toToolContent(getFile, true, body)[1]).to.deep.equal({
			type: 'resource',
			resource: { uri: body.file.url, mimeType: 'text/plain', blob: body.content },
		});
	});

	it('returns any other file as a resource at its download address', () => {
		const body = fileBody('application/pdf', base64('%PDF'));

		expect(toToolContent(getFile, true, body)).to.deep.equal([
			{ type: 'text', text: JSON.stringify({ file: body.file }) },
			{ type: 'resource', resource: { uri: body.file.url, mimeType: 'application/pdf', blob: body.content } },
		]);
	});

	it('returns a file without a media type as binary data', () => {
		const body = fileBody(undefined, base64('data'));

		expect(toToolContent(getFile, true, body)[1]).to.have.nested.property('resource.mimeType', 'application/octet-stream');
	});

	it('returns the JSON of a binary file without a download address', () => {
		const body = { ...fileBody('application/pdf', base64('%PDF')), file: { _id: 'file-id', type: 'application/pdf', size: 4 } };

		expect(toToolContent(getFile, true, body)).to.deep.equal([{ type: 'text', text: JSON.stringify(body) }]);
	});
});
