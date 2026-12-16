import type { IServerSettingsModify } from '@rocket.chat/apps-engine/definition/accessors';
import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';

import type { HostClient } from '../../host';

export class ServerSettingsModify implements IServerSettingsModify {
	constructor(private readonly host: HostClient) {}

	public async hideGroup(name: string): Promise<void> {
		await this.host.request('serverSetting.hideGroup', { name });
	}

	public async hideSetting(id: string): Promise<void> {
		await this.host.request('serverSetting.hideSetting', { id });
	}

	public async modifySetting(setting: ISetting): Promise<void> {
		await this.host.request('serverSetting.updateOne', { setting });
	}

	public async incrementValue(id: ISetting['id'], value = 1): Promise<void> {
		await this.host.request('serverSetting.incrementValue', { id, value });
	}
}
