import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';
import type { IEmail } from '@rocket.chat/apps-engine/definition/email';
import type { IRole } from '@rocket.chat/apps-engine/definition/roles';
import { isErrorObject, isSuccessObject, type JsonRpc } from '@rocket.chat/apps/protocol/dist/framing/jsonrpc';

import { EmailCreator } from '../../../../base-runtime/src/lib/accessors/modify/EmailCreator';
import { RoleRead } from '../../../../base-runtime/src/lib/accessors/read/RoleRead';
import { bridgeCall } from '../../../../base-runtime/src/lib/bridges/bridgeCall';
import { createHostClient } from '../../../../base-runtime/src/lib/host';
import * as Messenger from '../../../../base-runtime/src/lib/messenger';
import { startMainLoop } from '../../../../base-runtime/src/mainLoop';
import registerErrorListeners from '../../../../node-runtime/src/error-handlers';
import { hostContract } from '../../../../protocol/src/contracts/hostContract';
import type { Procedure } from '../../../../protocol/src/rpc/contract';
import type { AppManager } from '../../../../src/server/AppManager';
import { EmailBridge } from '../../../../src/server/bridges/EmailBridge';
import { RoleBridge } from '../../../../src/server/bridges/RoleBridge';
import type { IParseAppPackageResult } from '../../../../src/server/compiler';
import { AppPermissionManager } from '../../../../src/server/managers/AppPermissionManager';
import { NodeRuntimeSubprocessController } from '../../../../src/server/runtime/node/AppsEngineNodeRuntime';
import type { IAppStorageItem } from '../../../../src/server/storage';
import { TestInfastructureSetup } from '../../../test-data/utilities';

type StubCall = { method: string; args: unknown[] };

/** Replaces only the abstract methods, so the real `do*` methods run their permission checks. */
class RecordingEmailBridge extends EmailBridge {
	public readonly calls: StubCall[] = [];

	protected async sendEmail(...args: [IEmail, string]): Promise<void> {
		this.calls.push({ method: 'sendEmail', args });
	}
}

const ROLE: IRole = { id: 'admin', name: 'admin', description: 'the admin role' };

class RecordingRoleBridge extends RoleBridge {
	public readonly calls: StubCall[] = [];

	protected async getOneByIdOrName(...args: [string, string]): Promise<IRole | null> {
		this.calls.push({ method: 'getOneByIdOrName', args });

		return ROLE;
	}

	protected async getCustomRoles(...args: [string]): Promise<IRole[]> {
		this.calls.push({ method: 'getCustomRoles', args });

		return [ROLE];
	}
}

/**
 * The emission of the accessors before they moved to the host client, copied from the deleted code.
 * Each domain that moves to the contract adds the bridgeCall lines it deletes from its accessors, and E replaces the table with recorded fixtures.
 */
const legacyEmitters = {
	'role.getOneByIdOrName': (send: typeof Messenger.sendRequest, idOrName: string) =>
		bridgeCall(send, 'getRoleBridge', 'doGetOneByIdOrName', idOrName, 'APP_ID'),
	'role.getCustomRoles': (send: typeof Messenger.sendRequest) => bridgeCall(send, 'getRoleBridge', 'doGetCustomRoles', 'APP_ID'),
	'email.sendEmail': async (send: typeof Messenger.sendRequest, email: IEmail) => {
		await bridgeCall(send, 'getEmailBridge', 'doSendEmail', email, 'APP_ID');
	},
} as const;

const EMAIL: IEmail = {
	to: ['a@b.c', 'd@e.f'],
	from: 'x@y.z',
	subject: 's',
	text: 't',
	headers: { 'X-Test': { nested: ['1'] } } as never,
};

type Case = {
	name: string;
	path: keyof typeof legacyEmitters;
	viaContract: (accessors: { role: RoleRead; email: EmailCreator }) => Promise<unknown>;
	viaLegacy: (send: typeof Messenger.sendRequest) => Promise<unknown>;
};

const cases: Case[] = [
	{
		name: 'roleRead.getOneByIdOrName',
		path: 'role.getOneByIdOrName',
		viaContract: ({ role }) => role.getOneByIdOrName('admin'),
		viaLegacy: (send) => legacyEmitters['role.getOneByIdOrName'](send, 'admin'),
	},
	{
		name: 'roleRead.getCustomRoles',
		path: 'role.getCustomRoles',
		viaContract: ({ role }) => role.getCustomRoles(),
		viaLegacy: (send) => legacyEmitters['role.getCustomRoles'](send),
	},
	{
		name: 'emailCreator.send',
		path: 'email.sendEmail',
		viaContract: ({ email }) => email.send(EMAIL),
		viaLegacy: (send) => legacyEmitters['email.sendEmail'](send, EMAIL),
	},
];

/** A contract path that no case emits, each with the reason it needs no emitter in this test. */
const NO_EMITTER_ALLOWLIST: Record<string, string> = {};

/** The parts of an answer that do not depend on the random id of the request. */
const describeAnswer = (answer: JsonRpc) => {
	if (isSuccessObject(answer)) {
		return { result: answer.result };
	}

	if (isErrorObject(answer)) {
		return { code: answer.error.code, message: answer.error.message };
	}

	return assert.fail('the host answered with a notification');
};

const contractPaths = Object.entries(hostContract).flatMap(([domain, procedures]) =>
	Object.keys(procedures as Record<string, Procedure>).map((name) => `${domain}.${name}`),
);

describe('the round trip of the host contract', () => {
	let manager: AppManager;
	let controller: NodeRuntimeSubprocessController;
	let appPackage: IParseAppPackageResult;

	let emailBridge: RecordingEmailBridge;
	let roleBridge: RecordingRoleBridge;
	let answers: unknown[];
	const emitted = new Set<string>();

	const originalSend = process.send;

	/** What reaches the host after the real sanitizer and a structured clone, as it would through the IPC channel. */
	const deliver = async (message: JsonRpc) => {
		await controller['handleIncomingMessage'](structuredClone(message) as never);
	};

	before(async () => {
		const infrastructure = new TestInfastructureSetup();
		manager = infrastructure.getMockManager();

		const buffer = await fs.readFile(path.join(__dirname, '../../../test-data/apps/hello-world-test_0.0.1.zip'));
		appPackage = await manager.getParser().unpackageApp(buffer);

		controller = new NodeRuntimeSubprocessController(manager, appPackage, {
			id: 'hello-world-test',
			status: AppStatus.MANUALLY_ENABLED,
		} as IAppStorageItem);
	});

	/** Puts fresh recording stubs behind the bridges of the manager and captures the answers of the controller. */
	const setup = () => {
		emailBridge = new RecordingEmailBridge();
		roleBridge = new RecordingRoleBridge();
		answers = [];

		mock.method(manager.getBridges(), 'getEmailBridge', () => emailBridge);
		mock.method(manager.getBridges(), 'getRoleBridge', () => roleBridge);
		mock.method(controller['messenger'], 'send', async (answer: unknown) => {
			answers.push(structuredClone(answer));
		});
	};

	beforeEach(() => {
		// Stands for the IPC channel in both directions.
		process.send = ((message: JsonRpc, _a: unknown, _b: unknown, callback: (error: Error | null) => void) => {
			emitted.add((message as { method: string }).method);
			callback(null);

			void (async () => {
				await deliver(message);

				if (!('id' in message) || message.id === undefined) {
					return;
				}

				const response = answers.at(-1) as JsonRpc;
				const payload = isErrorObject(response) ? { error: new Error(response.error.message) } : { detail: response };

				Messenger.RPCResponseObserver.emit(`response:${message.id}`, payload);
			})();

			return true;
		}) as typeof process.send;
	});

	afterEach(() => {
		process.send = originalSend;
		mock.restoreAll();
	});

	const grant = (granted: boolean) => {
		mock.method(AppPermissionManager, 'notifyAboutError', () => undefined);

		return mock.method(AppPermissionManager, 'hasPermission', (_appId: string, permission: unknown) => (granted ? permission : undefined));
	};

	/** Runs one accessor call on one path and records what the caller got, what the host answered and what the stubs saw. */
	const run = async (permitted: boolean, call: (accessors: { role: RoleRead; email: EmailCreator }) => Promise<unknown>) => {
		const host = createHostClient(Messenger.sendRequest);

		mock.restoreAll();
		setup();
		grant(permitted);

		let outcome: { value: unknown } | { error: string };

		try {
			outcome = { value: await call({ role: new RoleRead(host), email: new EmailCreator(host) }) };
		} catch (error) {
			outcome = { error: (error as Error).message };
		}

		const [answer] = answers as JsonRpc[];

		assert.ok(answer, 'the host answered');

		return { outcome, response: describeAnswer(answer), calls: [...emailBridge.calls, ...roleBridge.calls] };
	};

	cases.forEach((testCase) => {
		describe(testCase.name, () => {
			[true, false].forEach((permitted) => {
				it(`${permitted ? 'with' : 'without'} the permission, makes the same stub calls and answers the same on the contract and the legacy path`, async () => {
					const legacy = await run(permitted, () => testCase.viaLegacy(Messenger.sendRequest));

					const contract = await run(permitted, (accessors) => testCase.viaContract(accessors));

					assert.deepStrictEqual(contract.calls, legacy.calls);
					assert.deepStrictEqual(contract.outcome, legacy.outcome);
					assert.deepStrictEqual(contract.response, legacy.response);

					if (permitted) {
						assert.strictEqual(contract.calls.length, 1);
						assert.strictEqual(contract.calls.at(-1)?.args.at(-1), controller['getAppId']());
					} else {
						assert.deepStrictEqual(contract.calls, []);
					}
				});
			});
		});
	});

	it('gives a field whose value reads APP_ID to the host method unchanged (the contract path only: the legacy path rewrites the value)', async () => {
		const { outcome, calls } = await run(true, ({ role }) => role.getOneByIdOrName('APP_ID'));

		assert.deepStrictEqual(outcome, { value: ROLE });
		assert.deepStrictEqual(calls, [{ method: 'getOneByIdOrName', args: ['APP_ID', controller['getAppId']()] }]);
	});

	describe('the runtime notifications', () => {
		it('sends runtime.log from Messenger.log to the host log', async () => {
			setup();

			const log = mock.method(console, 'log', () => undefined);

			Messenger.log(['a line', 2]);
			await new Promise((resolve) => setImmediate(resolve));

			assert.deepStrictEqual(log.mock.calls[0]?.arguments, ['SUBPROCESS LOG', ['a line', 2]]);
			assert.ok(emitted.has('runtime.log'));
		});

		(['uncaughtException', 'unhandledRejection'] as const).forEach((origin) => {
			it(`sends runtime.${origin} from the listener of the node runtime with the error text`, async () => {
				let listener: ((error: unknown, origin: string) => void) | undefined;

				mock.method(process, 'on', (event: string, handler: typeof listener) => {
					if (event === 'uncaughtException') {
						listener = handler;
					}

					return process;
				});
				registerErrorListeners();
				mock.restoreAll();
				setup();

				const store = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve({} as never));

				assert.ok(listener, 'the node runtime registered a listener');
				listener(new Error('it broke'), origin);
				await new Promise((resolve) => setImmediate(resolve));

				assert.strictEqual(store.mock.calls.length, 1);

				const entry = store.mock.calls[0].arguments[0] as { method: string; entries: { args: unknown[] }[] };

				assert.strictEqual(entry.method, `runtime:${origin}`);
				assert.match(String(entry.entries[0].args[0]), /^Error: it broke/);
				assert.ok(emitted.has(`runtime.${origin}`));
			});
		});

		it('sends runtime.ready when the main loop starts', async () => {
			setup();

			const onReady = mock.fn();
			const connected = Object.getOwnPropertyDescriptor(process, 'connected');

			controller.on('ready', onReady);
			mock.method(process, 'on', () => process);
			Object.defineProperty(process, 'connected', { value: true, configurable: true });

			try {
				startMainLoop();
				await new Promise((resolve) => setImmediate(resolve));
			} finally {
				controller.off('ready', onReady);

				if (connected) {
					Object.defineProperty(process, 'connected', connected);
				} else {
					delete (process as { connected?: boolean }).connected;
				}
			}

			assert.strictEqual(onReady.mock.callCount(), 1);
			assert.ok(emitted.has('runtime.ready'));
		});
	});

	it('emits every path of the contract, or names it on the allowlist with a reason', () => {
		const missing = contractPaths.filter((contractPath) => !emitted.has(contractPath) && !(contractPath in NO_EMITTER_ALLOWLIST));

		assert.deepStrictEqual(missing, [], 'a contract path has no emitter in this test');

		for (const [allowed, reason] of Object.entries(NO_EMITTER_ALLOWLIST)) {
			assert.ok(contractPaths.includes(allowed), `${allowed} is on the allowlist but not in the contract`);
			assert.ok(reason.length > 0);
		}
	});
});
