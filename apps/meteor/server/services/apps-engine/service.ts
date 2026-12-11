import { Apps, AppEvents } from '@rocket.chat/apps';
import type { IGetAppsFilter } from '@rocket.chat/apps/dist/server/IGetAppsFilter';
import type { IAppStorageItem } from '@rocket.chat/apps/dist/server/storage/IAppStorageItem';
import type { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';
import { AppStatusUtils } from '@rocket.chat/apps-engine/definition/AppStatus';
import type { IAppInfo } from '@rocket.chat/apps-engine/definition/metadata';
import type { AppStatusReport, IAppsEngineService } from '@rocket.chat/core-services';
import { ServiceClassInternal } from '@rocket.chat/core-services';
import { InstanceStatus } from '@rocket.chat/instance-status';

import { isRunningMs } from '../../lib/isRunningMs';
import { SystemLogger } from '../../lib/logger/system';

export class AppsEngineNoNodesFoundError extends Error {
	constructor(message = 'Not enough Apps-Engine nodes in deployment') {
		super(message);
	}
}

export class AppsEngineService extends ServiceClassInternal implements IAppsEngineService {
	protected name = 'apps-engine';

	constructor() {
		super();

		this.onEvent('presence.status', async ({ user, previousStatus }): Promise<void> => {
			await Apps.self?.triggerEvent(AppEvents.IPostUserStatusChanged, {
				user,
				currentStatus: user.status,
				previousStatus,
			});
		});

		this.onEvent('apps.added', async (appId: string): Promise<void> => {
			Apps.self?.getRocketChatLogger().debug({
				msg: '"apps.added" event received for app',
				appId,
			});
			// if the app already exists in this instance, don't load it again
			const app = Apps.self?.getManager()?.getOneById(appId);

			if (app) {
				Apps.self?.getRocketChatLogger().info({
					msg: '"apps.added" event received for app, but it already exists in this instance',
					appId,
				});
				return;
			}

			await Apps.self?.getManager()?.addLocal(appId);
		});

		this.onEvent('apps.removed', async (appId: string): Promise<void> => {
			Apps.self?.getRocketChatLogger().debug({
				msg: '"apps.removed" event received for app',
				appId,
			});
			const app = Apps.self?.getManager()?.getOneById(appId);
			if (!app) {
				Apps.self?.getRocketChatLogger().info({
					msg: '"apps.removed" event received for app, but it could not be found in this instance',
					appId,
				});
				return;
			}

			await Apps.self?.getManager()?.removeLocal(appId);
		});

		this.onEvent('apps.updated', async (appId: string, originInstanceId?: string): Promise<void> => {
			Apps.self?.getRocketChatLogger().debug({
				msg: '"apps.updated" event received for app',
				appId,
			});

			if (originInstanceId && originInstanceId === InstanceStatus.id()) {
				Apps.self?.getRocketChatLogger().debug({
					msg: '"apps.updated" event ignored: originated from this instance',
					appId,
				});
				return;
			}

			const storageItem = await Apps.self?.getStorage()?.retrieveOne(appId);
			if (!storageItem) {
				Apps.self?.getRocketChatLogger().info({
					msg: '"apps.updated" event received for app, but it could not be found in the storage',
					appId,
				});
				return;
			}

			const appPackage = await Apps.self?.getAppSourceStorage()?.fetch(storageItem);
			if (!appPackage) {
				return;
			}

			const isEnabled = AppStatusUtils.isEnabled(storageItem.status);
			if (isEnabled) {
				await Apps.self?.getManager()?.updateAndStartupLocal(storageItem, appPackage);
			} else {
				await Apps.self?.getManager()?.updateAndInitializeLocal(storageItem, appPackage);
			}
		});

		this.onEvent('apps.statusUpdate', async (appId: string, status: AppStatus): Promise<void> => {
			Apps.self?.getRocketChatLogger().debug({
				msg: '"apps.statusUpdate" event received for app with status',
				appId,
				status,
			});
			const app = Apps.self?.getManager()?.getOneById(appId);
			if (!app) {
				Apps.self?.getRocketChatLogger().info({
					msg: '"apps.statusUpdate" event received for app, but it could not be found in this instance',
					appId,
					status,
				});
				return;
			}

			if ((await app.getStatus()) === status) {
				Apps.self?.getRocketChatLogger().info({
					msg: '"apps.statusUpdate" event received for app, but the status is the same',
					appId,
					status,
				});
				return;
			}

			if (AppStatusUtils.isEnabled(status)) {
				await Apps.self?.getManager()?.enable(appId).catch(SystemLogger.error);
			} else if (AppStatusUtils.isDisabled(status)) {
				await Apps.self?.getManager()?.disable(appId, status, true).catch(SystemLogger.error);
			}
		});

		this.onEvent('apps.settingUpdated', async (appId: string, setting): Promise<void> => {
			Apps.self?.getRocketChatLogger().debug({
				msg: '"apps.settingUpdated" event received for app',
				appId,
				setting,
			});
			const app = Apps.self?.getManager()?.getOneById(appId);
			const oldSetting = app?.getStorageItem().settings[setting.id].value;

			// avoid updating the setting if the value is the same,
			// which caused an infinite loop
			// and sometimes the settings can be an array
			// so we need to convert it to JSON stringified to compare it

			if (JSON.stringify(oldSetting) === JSON.stringify(setting.value)) {
				Apps.self?.getRocketChatLogger().info({
					msg: '"apps.settingUpdated" event received for app, but the setting value is the same',
					appId,
					settingId: setting.id,
				});
				return;
			}

			await Apps.self?.getManager()?.getSettingsManager().updateAppSetting(appId, setting);
		});

		this.onEvent('apps.logStoragePolicyUpdated', async (appId): Promise<void> => {
			await Apps.self
				?.getManager()
				?.getSettingsManager()
				.applyStoredLogStoragePolicy(appId)
				.catch((error) => SystemLogger.error(error));
		});
	}

	isInitialized(): boolean {
		return Boolean(Apps.self?.isInitialized());
	}

	async getApps(query: IGetAppsFilter): Promise<IAppInfo[] | undefined> {
		return (await Apps.self?.getManager()?.get(query))?.map((app) => app.getInfo());
	}

	async getAppStorageItemById(appId: string): Promise<IAppStorageItem | undefined> {
		const app = Apps.self?.getManager()?.getOneById(appId);

		if (!app) {
			return;
		}

		return app.getStorageItem();
	}

	async getAppsStatusLocal(): Promise<{ status: AppStatus; appId: string }[]> {
		const apps = await Apps.self?.getManager()?.get();

		if (!apps) {
			return [];
		}

		return Promise.all(
			apps.map(async (app) => ({
				status: await app.getStatus(),
				appId: app.getID(),
			})),
		);
	}

	async getAppsStatusInNodes(): Promise<AppStatusReport> {
		if (!isRunningMs()) {
			throw new Error('Getting apps status in cluster is only available in microservices mode');
		}

		if (!this.api) {
			throw new Error('AppsEngineService is not initialized');
		}

		// If we are running MS AND this.api is defined, we KNOW there is a local node
		/* oxlint-disable-next-line @typescript-eslint/no-non-null-assertion */
		const { id: localNodeId } = (await this.api.nodeList()).find((node) => node.local)!;

		const services: { name: string; nodes: string[] }[] = await this.api?.call('$node.services', { onlyActive: true });

		// We can filter out the local node because we already know its status
		const availableNodes = services?.find((service) => service.name === 'apps-engine')?.nodes;

		// Subtract 1 for the local node
		if (!availableNodes || availableNodes.length - 1 < 1) {
			throw new AppsEngineNoNodesFoundError();
		}

		const statusByApp: AppStatusReport = {};

		const apps: Promise<void>[] = availableNodes.map(async (nodeID) => {
			const appsStatus: Awaited<ReturnType<typeof this.getAppsStatusLocal>> | undefined = await this.api?.call(
				'apps-engine.getAppsStatusLocal',
				[],
				{ nodeID },
			);

			if (!appsStatus) {
				throw new Error(`Failed to get apps status from node ${nodeID}`);
			}

			appsStatus.forEach(({ status, appId }) => {
				if (!statusByApp[appId]) {
					statusByApp[appId] = [];
				}

				statusByApp[appId].push({ instanceId: nodeID, isLocal: nodeID === localNodeId, status });
			});
		});

		await Promise.all(apps);

		return statusByApp;
	}
}
