import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';
import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';

import { BaseBridge } from './BaseBridge';

/**
 * An abstract class which will contain various methods related to Apps
 * which are called for various inner detail working changes. This
 * allows for us to notify various external components of internal
 * changes.
 */
export abstract class AppDetailChangesBridge extends BaseBridge {
	public doOnAppSettingsChange(appId: string, setting: ISetting): void {
		return this.onAppSettingsChange(appId, setting);
	}

	public doOnAppLogStoragePolicyChange(appId: string, policy: AppLogStoragePolicy): void {
		return this.onAppLogStoragePolicyChange(appId, policy);
	}

	protected abstract onAppSettingsChange(appId: string, setting: ISetting): void;

	protected abstract onAppLogStoragePolicyChange(appId: string, policy: AppLogStoragePolicy): void;
}
