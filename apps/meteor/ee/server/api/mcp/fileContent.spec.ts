import { toFileToolContent } from './fileContent';

const SITE_URL = 'https://chat.example.com/sub';

const bodyFor = (type: string | undefined, text: string, name = 'file') => ({
	file: { _id: 'file-id', name, type, size: text.length, rid: 'room-id' },
	content: Buffer.from(text).toString('base64'),
	success: true,
});

describe('toFileToolContent', () => {
	it('returns an image as an image block a client can show', () => {
		const body = bodyFor('image/png', 'png-bytes', 'logo.png');

		expect(toFileToolContent(body, SITE_URL)).toEqual([
			{ type: 'text', text: JSON.stringify({ file: body.file }) },
			{ type: 'image', data: body.content, mimeType: 'image/png' },
		]);
	});

	it('returns a text file as its decoded text', () => {
		const body = bodyFor('text/markdown', '# Notes\n\nçã', 'notes.md');

		expect(toFileToolContent(body, SITE_URL)?.[1]).toEqual({ type: 'text', text: '# Notes\n\nçã' });
	});

	it('returns JSON as text', () => {
		expect(toFileToolContent(bodyFor('application/ld+json', '{}'), SITE_URL)?.[1]).toEqual({ type: 'text', text: '{}' });
	});

	it('returns any other file as a binary resource at its download URL', () => {
		const body = bodyFor('application/pdf', '%PDF', 'Q3 report.pdf');

		expect(toFileToolContent(body, SITE_URL)?.[1]).toEqual({
			type: 'resource',
			resource: {
				uri: 'https://chat.example.com/sub/file-upload/file-id/Q3%20report.pdf',
				mimeType: 'application/pdf',
				blob: body.content,
			},
		});
	});

	it('treats a file without a type as binary', () => {
		expect(toFileToolContent(bodyFor(undefined, 'x'), `${SITE_URL}/`)?.[1]).toMatchObject({
			type: 'resource',
			resource: { uri: 'https://chat.example.com/sub/file-upload/file-id/file', mimeType: 'application/octet-stream' },
		});
	});

	it('leaves a body that is not a file to the default rendering', () => {
		expect(toFileToolContent({ error: 'File not found' }, SITE_URL)).toBeUndefined();
	});
});
