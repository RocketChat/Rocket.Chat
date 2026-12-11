import type { IIncomingIntegration } from '@rocket.chat/core-typings';

import { IsolatedVMScriptEngine } from './isolated-vm';

jest.mock('@rocket.chat/server-fetch', () => ({ serverFetch: jest.fn(), Response: class {} }));
jest.mock('../updateHistory', () => ({ updateHistory: jest.fn() }));
jest.mock('../../logger', () => {
	const logger = { info: jest.fn(), debug: jest.fn(), error: jest.fn(), warn: jest.fn() };
	return { incomingLogger: logger, outgoingLogger: logger };
});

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
} as unknown as IIncomingIntegration;

const runScript = (engine: IsolatedVMScriptEngine<true>, content: Record<string, unknown> = {}) =>
	engine.processIncomingRequest({ integration, request: { content } as any });

describe('IsolatedVMScriptEngine', () => {
	it('runs the next request after a request exhausts the script memory', async () => {
		const engine = new IsolatedVMScriptEngine(true);

		await expect(runScript(engine, { exhaustMemory: true })).rejects.toThrow('error-running-script');
		expect((engine as any).compiledScripts['integration-id'].isolate.isDisposed).toBe(true);

		await expect(runScript(engine)).resolves.toEqual({ content: { text: 'ok' } });
	});
});
