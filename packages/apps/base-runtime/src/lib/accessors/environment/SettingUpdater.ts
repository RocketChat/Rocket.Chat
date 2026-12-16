import type { ISettingUpdater } from '@rocket.chat/apps-engine/definition/accessors/ISettingUpdater';
import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';

import type { HostClient } from '../../host';

// The "not found" guard and the AppSettingsManager persistence run host-side in the
// AppResourceBridge (they depend on the ProxiedApp storage item and the settings manager); the
// runtime accessor is a thin forwarder.
export class SettingUpdater implements ISettingUpdater {
	constructor(private readonly host: HostClient) {}

	public async updateValue(id: ISetting['id'], value: ISetting['value']): Promise<void> {
		await this.host.request('appResource.updateSettingValue', { id, value });
	}

	public async updateSelectOptions(id: ISetting['id'], values: ISetting['values']): Promise<void> {
		await this.host.request('appResource.updateSettingSelectOptions', { id, values });
	}
}
