import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const serverFetch = sinon.stub();

let SlackAPI: typeof import('./SlackAPI').SlackAPI;

const createResponse = (status: number, contentType: string, body = 'file-bytes') => ({
	ok: status >= 200 && status < 300,
	status,
	headers: new Map([['content-type', contentType]]),
	buffer: sinon.stub().resolves(Buffer.from(body)),
	body: { destroy: sinon.stub() },
});

describe('SlackAPI', () => {
	before(async () => {
		mock.module('@rocket.chat/server-fetch', { exports: { serverFetch } });
		({ SlackAPI } = await import('./SlackAPI'));
	});
	after(() => mock.restoreAll());

	describe('downloadFile', () => {
		beforeEach(() => {
			serverFetch.reset();
		});

		it('should download the file with the token', async () => {
			serverFetch.resolves(createResponse(200, 'image/png'));

			const result = await new SlackAPI('xoxb-token').downloadFile('https://files.slack.com/files-pri/T1-F1/download/a.png', 100);

			expect(result.content.toString()).to.equal('file-bytes');
			expect(result.contentType).to.equal('image/png');
			const [url, options] = serverFetch.firstCall.args;
			expect(url).to.equal('https://files.slack.com/files-pri/T1-F1/download/a.png');
			expect(options).to.deep.equal({ headers: { Authorization: 'Bearer xoxb-token' }, size: 100, timeout: 300_000 });
		});

		it('should not limit the body size when the limit is disabled', async () => {
			serverFetch.resolves(createResponse(200, 'image/png'));

			await new SlackAPI('xoxb-token').downloadFile('https://files.slack-files.com/F1/a.png', -1);

			expect(serverFetch.firstCall.args[1]).to.not.have.property('size');
		});

		[
			'http://files.slack.com/files-pri/T1-F1/download/a.png',
			'https://files.slack.com.example.com/a.png',
			'https://example.com/slack.com/a.png',
			'https://notslack.com/a.png',
		].forEach((fileUrl) => {
			it(`should not send the token to ${fileUrl}`, async () => {
				await expect(new SlackAPI('xoxb-token').downloadFile(fileUrl, 100)).to.be.rejectedWith('error-invalid-slack-file-url');
				expect(serverFetch.called).to.be.false;
			});
		});

		it('should reject an error response', async () => {
			const response = createResponse(404, 'text/plain');
			serverFetch.resolves(response);

			await expect(new SlackAPI('xoxb-token').downloadFile('https://files.slack.com/a.png', 100)).to.be.rejectedWith(
				'Unexpected response status 404',
			);
			sinon.assert.calledOnce(response.body.destroy);
		});

		it('should stop the transfer of a file it fails to read', async () => {
			const response = createResponse(200, 'image/png');
			response.buffer.rejects(new Error('content size at https://files.slack.com/a.png over limit: 100'));
			serverFetch.resolves(response);

			await expect(new SlackAPI('xoxb-token').downloadFile('https://files.slack.com/a.png', 100)).to.be.rejectedWith('over limit');
			sinon.assert.calledOnce(response.body.destroy);
		});
	});
});
