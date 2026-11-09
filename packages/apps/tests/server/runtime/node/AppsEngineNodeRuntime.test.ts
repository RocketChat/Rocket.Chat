import * as assert from 'node:assert';
import * as child_process from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import { describe, it, before, after } from 'node:test';

import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus.js';
import type { IPermission } from '@rocket.chat/apps-engine/definition/permissions/IPermission.js';

import type { AppManager } from '../../../../src/server/AppManager.js';
import type { IParseAppPackageResult } from '../../../../src/server/compiler/index.js';
import { AppPermissions } from '../../../../src/server/permissions/AppPermissions.js';
import { NodeRuntimeSubprocessController } from '../../../../src/server/runtime/node/AppsEngineNodeRuntime.js';
import type { IAppStorageItem } from '../../../../src/server/storage/index.js';
import { TestInfastructureSetup } from '../../../test-data/utilities.js';

describe('NodeRuntimeSubprocessController', () => {
	let manager: AppManager;
	let appPackage: IParseAppPackageResult;

	before(async () => {
		manager = new TestInfastructureSetup().getMockManager();

		const appPackageBuffer = await fs.readFile(path.join(import.meta.dirname, '../../../test-data/apps/hello-world-test_0.0.1.zip'));
		appPackage = await manager.getParser().unpackageApp(appPackageBuffer);
	});

	// The node options the controller passes before the runtime script, for an app with the given grant.
	const getNodeOptions = (permissionsGranted: Array<IPermission> | undefined): Array<string> => {
		const storageItem = { id: 'hello-world-test', status: AppStatus.MANUALLY_ENABLED, permissionsGranted } as IAppStorageItem;
		const controller = new NodeRuntimeSubprocessController(manager, appPackage, storageItem);

		const { args } = controller['buildProcessConfiguration']();

		return args.slice(0, args.indexOf(controller['scriptRuntimePath']));
	};

	describe('network access', () => {
		let server: net.Server;
		let port: number;

		before(async () => {
			server = net.createServer((socket) => socket.end());
			await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
			port = (server.address() as net.AddressInfo).port;
		});

		after(async () => {
			await new Promise((resolve) => server.close(resolve));
		});

		// Runs code that opens a TCP connection, under the given node options, and reports how it ended.
		const connectWith = (nodeOptions: Array<string>): Promise<{ code: number | null; stderr: string }> => {
			const script = `
				try {
					require('node:net')
						.connect(${port}, '127.0.0.1', function () { this.end(); })
						.on('error', (err) => { console.error(err.code); process.exit(1); });
				} catch (err) {
					console.error(err.code);
					process.exit(1);
				}
			`;

			return new Promise((resolve) => {
				child_process.execFile(process.execPath, [...nodeOptions, '-e', script], (err, _stdout, stderr) => {
					resolve({ code: err ? ((err.code as number | undefined) ?? null) : 0, stderr });
				});
			});
		};

		it('allows the network when the app was granted the networking permission', async () => {
			const nodeOptions = getNodeOptions([AppPermissions.networking.default]);

			assert.ok(nodeOptions.includes('--allow-net'));

			const { code, stderr } = await connectWith(nodeOptions);

			assert.strictEqual(code, 0, stderr);
		});

		it('allows the network when the app has no explicit grant', async () => {
			const nodeOptions = getNodeOptions(undefined);

			assert.ok(nodeOptions.includes('--allow-net'));

			const { code, stderr } = await connectWith(nodeOptions);

			assert.strictEqual(code, 0, stderr);
		});

		it('blocks the network when the app was not granted the networking permission', async () => {
			const nodeOptions = getNodeOptions([AppPermissions.persistence.default]);

			assert.ok(!nodeOptions.includes('--allow-net'));

			const { code, stderr } = await connectWith(nodeOptions);

			assert.notStrictEqual(code, 0);
			assert.match(stderr, /ERR_ACCESS_DENIED/);
		});
	});
});
