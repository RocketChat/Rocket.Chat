import { describe, it } from 'node:test';

import type { IIncomingIntegration } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { IsolatedVMScriptEngine } from './isolated-vm';

const script = `class Script {
	process_incoming_request({ request }) {
		if (request.content.exhaustMemory) {
			const chunks = [];
			while (true) chunks.push(new Array(1e5).fill('x'));
		}

		return { content: { text: 'ok' } };
	}
}`;

const integration = {
	_id: 'integration-id',
	name: 'test',
	scriptEnabled: true,
	scriptCompiled: script,
	_updatedAt: new Date(1),
} as IIncomingIntegration;

describe('IsolatedVMScriptEngine', () => {
	it('should run the next request after a script runs out of memory', async () => {
		const engine = new IsolatedVMScriptEngine(true);
		const run = (content: Record<string, unknown>) =>
			engine.processIncomingRequest({
				integration,
				request: { content } as Parameters<typeof engine.processIncomingRequest>[0]['request'],
			});

		await expect(run({ exhaustMemory: true })).to.be.rejectedWith('error-running-script');

		expect(await run({})).to.deep.equal({ content: { text: 'ok' } });
	});
});
