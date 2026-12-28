import { EnterpriseCheck } from './EnterpriseCheck';

const startCheck = async (license: { valid: boolean; modules: string[] }) => {
	const actions: Record<string, (params: any) => unknown> = {
		'license.hasValidLicense': () => license.valid,
		'license.hasModule': ([module]: [string]) => license.modules.includes(module),
		'$node.services': () => [
			{ name: 'presence', nodes: ['node-a', 'node-b'] },
			{ name: 'license', nodes: ['node-c'] },
		],
	};

	const fatal = jest.fn();
	const service = {
		name: 'presence',
		broker: { nodeID: 'node-a', fatal, call: async (action: string, params: unknown) => actions[action](params) },
	};

	await EnterpriseCheck.started?.call(service as any);

	return fatal;
};

describe('EnterpriseCheck', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('should run a single node per service without the scalability module', async () => {
		const fatal = await startCheck({ valid: true, modules: ['saml-enterprise'] });

		await jest.advanceTimersByTimeAsync(60_000);

		expect(fatal).toHaveBeenCalled();
	});

	it('should run multiple nodes per service with the scalability module', async () => {
		const fatal = await startCheck({ valid: true, modules: ['scalability'] });

		await jest.advanceTimersByTimeAsync(60_000);

		expect(fatal).not.toHaveBeenCalled();
	});

	it('should return to a single node per service when the scalability module is removed', async () => {
		const license = { valid: true, modules: ['scalability'] };
		const fatal = await startCheck(license);

		await jest.advanceTimersByTimeAsync(60_000);
		license.modules = [];
		await jest.advanceTimersByTimeAsync(60_000);

		expect(fatal).toHaveBeenCalled();
	});
});
