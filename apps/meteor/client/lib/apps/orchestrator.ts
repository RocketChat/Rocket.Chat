import type { IPermission } from '@rocket.chat/apps-engine/definition/permissions/IPermission';
import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';
import { AppClientManager } from '@rocket.chat/apps/dist/client/AppClientManager';
import type { AppsEngineUIHost } from '@rocket.chat/apps/dist/client/AppsEngineUIHost';
import type { Serialized } from '@rocket.chat/core-typings';

import type { IAppExternalURL } from '../../definitions/IAppExternalURL';
import type { ICategory } from '../../definitions/ICategory';
import type { App } from '../../views/marketplace/types';
import { hasAtLeastOnePermission } from '../authorization';
import { rejectWithErrorBody } from '../rejectWithErrorBody';
import { sdk } from '../SDKClient';
import { dispatchToastMessage } from '../toast';
import { RealAppsEngineUIHost } from './RealAppsEngineUIHost';

const isErrorObject = (e: unknown): e is { error: string } =>
	typeof e === 'object' && e !== null && 'error' in e && typeof e.error === 'string';

class AppClientOrchestrator {
	private _appClientUIHost: AppsEngineUIHost;

	private _manager: AppClientManager;

	private _isLoaded: boolean;

	constructor() {
		this._appClientUIHost = new RealAppsEngineUIHost();
		this._manager = new AppClientManager(this._appClientUIHost);
		this._isLoaded = false;
	}

	public async load(): Promise<void> {
		if (!this._isLoaded) {
			this._isLoaded = true;
		}
	}

	public getAppClientManager(): AppClientManager {
		return this._manager;
	}

	public handleError(error: unknown): void {
		if (hasAtLeastOnePermission(['manage-apps'])) {
			dispatchToastMessage({
				type: 'error',
				message: error,
			});
		}
	}

	public async getInstalledApps(): Promise<App[]> {
		const result = await sdk.rest.get<'/apps/installed'>('/apps/installed', { includeClusterStatus: 'true' }).catch(rejectWithErrorBody);

		if ('apps' in result) {
			// TODO: chapter day: multiple results are returned, but we only need one
			return result.apps;
		}
		throw new Error('Invalid response from API');
	}

	public async getAppsFromMarketplace(isAdminUser?: boolean): Promise<{ apps: App[]; error?: unknown }> {
		let result: App[] = [];
		try {
			result = await sdk.rest
				.get('/apps/marketplace', { isAdminUser: isAdminUser ? isAdminUser.toString() : 'false' })
				.catch(rejectWithErrorBody);
		} catch (e) {
			if (isErrorObject(e)) {
				return { apps: [], error: e.error };
			}
			if (typeof e === 'string') {
				return { apps: [], error: e };
			}
		}

		if (!Array.isArray(result)) {
			// TODO: chapter day: multiple results are returned, but we only need one
			return { apps: [], error: 'Invalid response from API' };
		}

		const apps = result.map((app: App) => {
			const { latest, appRequestStats, price, pricingPlans, purchaseType, isEnterpriseOnly, modifiedAt, bundledIn, requestedEndUser } = app;
			return {
				...latest,
				appRequestStats,
				price,
				pricingPlans,
				purchaseType,
				isEnterpriseOnly,
				modifiedAt,
				bundledIn,
				requestedEndUser,
			};
		});

		return { apps, error: undefined };
	}

	public async getAppsOnBundle(bundleId: string): Promise<App[]> {
		const { apps } = await sdk.rest.get(`/apps/bundles/${bundleId}/apps`).catch(rejectWithErrorBody);
		return apps;
	}

	public async getApp(appId: string): Promise<App> {
		const { app } = await sdk.rest.get(`/apps/${appId}` as any).catch(rejectWithErrorBody);
		return app;
	}

	public async setAppSettings(appId: string, settings: ISetting[]): Promise<void> {
		await sdk.rest.post(`/apps/${appId}/settings`, { settings }).catch(rejectWithErrorBody);
	}

	public async installApp(appId: string, version: string, permissionsGranted?: IPermission[]): Promise<App> {
		const { app } = (await sdk.rest
			.post<'/apps'>('/apps', {
				appId,
				marketplace: true,
				version,
				permissionsGranted,
			})
			.catch(rejectWithErrorBody)) as { app: App };
		return app;
	}

	public async updateApp(appId: string, version: string, permissionsGranted?: IPermission[]): Promise<App> {
		const result = await sdk.rest
			.post<'/apps/:id'>(`/apps/${appId}`, {
				appId,
				marketplace: true,
				version,
				permissionsGranted,
			})
			.catch(rejectWithErrorBody);

		if ('app' in result) {
			return result.app;
		}
		throw new Error('App not found');
	}

	public async buildExternalUrl(appId: string, purchaseType: 'buy' | 'subscription' = 'buy', details = false): Promise<IAppExternalURL> {
		const result = await sdk.rest
			.get('/apps/buildExternalUrl', {
				appId,
				purchaseType,
				details: `${details}`,
			})
			.catch(rejectWithErrorBody);

		if ('url' in result) {
			return result;
		}

		throw new Error('Failed to build external url');
	}

	public async buildExternalAppRequest(appId: string) {
		const result = await sdk.rest
			.get('/apps/buildExternalAppRequest', {
				appId,
			})
			.catch(rejectWithErrorBody);

		if ('url' in result) {
			return result;
		}
		throw new Error('Failed to build App Request external url');
	}

	public async buildIncompatibleExternalUrl(appId: string, appVersion: string, action: string): Promise<IAppExternalURL> {
		const result = await sdk.rest
			.get('/apps/incompatibleModal', {
				appId,
				appVersion,
				action,
			})
			.catch(rejectWithErrorBody);

		if ('url' in result) {
			return result;
		}

		throw new Error('Failed to build external url');
	}

	public async getCategories(): Promise<Serialized<ICategory[]>> {
		const result = await sdk.rest.get('/apps/categories').catch(rejectWithErrorBody);

		if (Array.isArray(result)) {
			// TODO: chapter day: multiple results are returned, but we only need one
			return result;
		}
		throw new Error('Failed to get categories');
	}
}

export const AppClientOrchestratorInstance = new AppClientOrchestrator();
