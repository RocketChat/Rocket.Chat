import { AppMethod } from '@rocket.chat/apps-engine/definition/metadata';
import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';
import type { ISettingUpdateContext } from '@rocket.chat/apps-engine/definition/settings/ISettingUpdateContext';
import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';

import type { AppManager } from '../AppManager';
import { Utilities } from '../misc/Utilities';

export class AppSettingsManager {
	private lastLogStoragePolicyRead: Promise<void> = Promise.resolve();

	constructor(private manager: AppManager) {}

	public getAppSettings(appId: string): { [key: string]: ISetting } {
		const rl = this.manager.getOneById(appId);

		if (!rl) {
			throw new Error('No App found by the provided id.');
		}

		return Utilities.deepCloneAndFreeze(rl.getStorageItem().settings);
	}

	public getAppSetting(appId: string, settingId: string): ISetting {
		const settings = this.getAppSettings(appId);

		if (!settings[settingId]) {
			throw new Error('No setting found for the App by the provided id.');
		}

		return Utilities.deepCloneAndFreeze(settings[settingId]);
	}

	public async updateAppSetting(appId: string, setting: ISetting): Promise<void> {
		const rl = this.manager.getOneById(appId);

		if (!rl) {
			throw new Error('No App found by the provided id.');
		}

		const storageItem = rl.getStorageItem();

		const oldSetting = storageItem.settings[setting.id];
		if (!oldSetting) {
			throw new Error('No setting found for the App by the provided id.');
		}

		const decoratedSetting =
			(await rl.call(AppMethod.ON_PRE_SETTING_UPDATE, { oldSetting, newSetting: setting } as ISettingUpdateContext)) || setting;

		decoratedSetting.updatedAt = new Date();
		storageItem.settings[decoratedSetting.id] = decoratedSetting;

		await this.manager.getStorage().updateSetting(storageItem._id, decoratedSetting);

		this.manager.getBridges().getAppDetailChangesBridge().doOnAppSettingsChange(appId, decoratedSetting);

		await rl.call(AppMethod.ONSETTINGUPDATED, decoratedSetting);
	}

	/**
	 * Stores the admin's log storage policy for the app and has every server instance apply it.
	 */
	public async updateLogStoragePolicy(appId: string, policy: AppLogStoragePolicy): Promise<void> {
		const rl = this.manager.getOneById(appId);

		if (!rl) {
			throw new Error('No App found by the provided id.');
		}

		await this.manager.getStorage().updateLogStoragePolicy(rl.getStorageItem()._id, policy);

		this.manager.getBridges().getAppDetailChangesBridge().doOnAppLogStoragePolicyChange(appId);

		await this.applyStoredLogStoragePolicy(appId);
	}

	/**
	 * Applies the stored log storage policy to the app running on this instance.
	 *
	 * Instances can store policies and hear about them in different orders, so each one reads the
	 * policy back instead of trusting the order. The reads run one at a time, which leaves the app
	 * on the policy that was stored last.
	 */
	public applyStoredLogStoragePolicy(appId: string): Promise<void> {
		const applied = this.lastLogStoragePolicyRead.then(async () => {
			const stored = await this.manager.getStorage().retrieveOne(appId);
			const storageItem = this.manager.getOneById(appId)?.getStorageItem();

			if (stored && storageItem) {
				storageItem.logStoragePolicy = stored.logStoragePolicy;
			}
		});

		this.lastLogStoragePolicyRead = applied.catch(() => {});

		return applied;
	}
}
