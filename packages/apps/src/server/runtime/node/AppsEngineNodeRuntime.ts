import * as path from 'node:path';

import type { AppManager } from '../../AppManager';
import type { IParseAppPackageResult } from '../../compiler';
import { AppPermissions } from '../../permissions/AppPermissions';
import { getGrantedPermissions } from '../../permissions/getGrantedPermissions';
import type { IAppStorageItem } from '../../storage';
import { BaseRuntimeSubprocessController, type ProcessConfiguration } from '../base/BaseRuntimeSubprocessController';

export class NodeRuntimeSubprocessController extends BaseRuntimeSubprocessController {
	private readonly nodeBin = 'node';

	private readonly scriptRuntimePath: string;

	constructor(manager: AppManager, appPackage: IParseAppPackageResult, storageItem: IAppStorageItem) {
		super('node', manager, appPackage, storageItem);

		this.scriptRuntimePath = require.resolve('../../../../node-runtime/dist/main.js');
	}

	protected buildProcessConfiguration(): ProcessConfiguration {
		const allowedDirs = [this.tempFilePath, path.resolve(path.dirname(this.scriptRuntimePath), '..', '..'), this.appsEnginePath];
		// A bridge timeout may extend the wait but must preserve the host's full decision window.
		const bridgeTimeout = Number(process.env.APPS_ENGINE_BRIDGE_TIMEOUT);
		const requestTimeout =
			Number.isInteger(bridgeTimeout) && bridgeTimeout > this.options.timeout && bridgeTimeout <= 2_147_483_647
				? bridgeTimeout
				: this.options.timeout;

		const args = [
			'--permission',
			...allowedDirs.map((dir) => `--allow-fs-read=${dir}`),
			...(this.hasNetworkingPermission() ? ['--allow-net'] : []),
			this.scriptRuntimePath,
			'--subprocess',
			this.appPackage.info.id,
			'--spawnId',
			String(this.spawnId++),
			'--requestTimeout',
			String(requestTimeout),
		];

		// SECURITY: We control the command, the arguments and the script that will be executed.
		return {
			command: this.nodeBin,
			args,
			options: {
				env: {
					PATH: process.env.PATH,
				},
			},
		};
	}

	private hasNetworkingPermission(): boolean {
		return getGrantedPermissions(this.storageItem).some((p) => p.name === AppPermissions.networking.default.name);
	}
}
