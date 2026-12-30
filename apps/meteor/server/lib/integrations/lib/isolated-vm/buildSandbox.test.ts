import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';

import type { IIncomingIntegration } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { IsolatedVMScriptEngine } from './isolated-vm';

const runScript = (body: string) => {
	const engine = new IsolatedVMScriptEngine(true);
	const integration = {
		_id: 'integration-id',
		name: 'test',
		scriptEnabled: true,
		scriptCompiled: `class Script { async process_incoming_request() { ${body} } }`,
		_updatedAt: new Date(1),
	} as IIncomingIntegration;

	return engine.processIncomingRequest({ integration, request: {} as Parameters<typeof engine.processIncomingRequest>[0]['request'] });
};

describe('buildSandbox', () => {
	const server = http.createServer((req, res) => res.end(req.url === '/large' ? Buffer.alloc(20 * 1024 * 1024, 'x') : 'small'));
	let url: string;

	before(async () => {
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});

	after(() => new Promise((resolve) => server.close(resolve)));

	const fetchText = (path: string) =>
		runScript(`
			const text = await (await fetch('${url}${path}')).text();
			return { content: { text } };
		`);

	it('should give the script a response that fits in its memory', async () => {
		expect(await fetchText('/small')).to.deep.equal({ content: { text: 'small' } });
	});

	it('should fail only the script when a response does not fit in its memory', async () => {
		await expect(fetchText('/large')).to.be.rejectedWith('error-running-script');
	});

	it('should let the script catch a failed fetch', async () => {
		const error = await runScript(`return fetch('http://127.0.0.1:1/').catch(({ name, message }) => ({ name, message }));`);

		expect(error.name).to.equal('FetchError');
		expect(error.message).to.include('ECONNREFUSED');
	});

	it('should let the script catch a failed fetch with a very long message', async () => {
		const length = await runScript(`
			const url = 'http://127.0.0.1:1/' + 'x'.repeat(5 * 1024 * 1024);
			return fetch(url).catch((error) => error.message.length);
		`);

		expect(length).to.be.greaterThan(5 * 1024 * 1024);
	});
});
