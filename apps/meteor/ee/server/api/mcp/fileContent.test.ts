import { describe, it } from 'node:test';

import { expect } from 'chai';

import { toFileToolContent, type FileDetails } from './fileContent';

const SITE_URL = 'https://chat.example.com/sub';

const fileOf = (type: string, name = 'file'): FileDetails => ({ _id: 'file-id', name, type, size: 4, rid: 'room-id' });

describe('toFileToolContent', () => {
	it('should return an image as an image block, after the file details', () => {
		const file = fileOf('image/png', 'logo.png');

		expect(toFileToolContent(file, Buffer.from('png!'), SITE_URL)).to.deep.equal([
			{ type: 'text', text: JSON.stringify({ file }) },
			{ type: 'image', data: Buffer.from('png!').toString('base64'), mimeType: 'image/png' },
		]);
	});

	it('should return a text file as its decoded text', () => {
		expect(toFileToolContent(fileOf('text/markdown'), Buffer.from('# Notes\n\nçã'), SITE_URL)[1]).to.deep.equal({
			type: 'text',
			text: '# Notes\n\nçã',
		});
	});

	it('should return JSON as text', () => {
		expect(toFileToolContent(fileOf('application/ld+json'), Buffer.from('{}'), SITE_URL)[1]).to.deep.equal({ type: 'text', text: '{}' });
	});

	it('should return any other file as a binary resource at its download URL', () => {
		expect(toFileToolContent(fileOf('application/pdf', 'Q3 report.pdf'), Buffer.from('%PDF'), `${SITE_URL}/`)[1]).to.deep.equal({
			type: 'resource',
			resource: {
				uri: 'https://chat.example.com/sub/file-upload/file-id/Q3%20report.pdf',
				mimeType: 'application/pdf',
				blob: Buffer.from('%PDF').toString('base64'),
			},
		});
	});
});
