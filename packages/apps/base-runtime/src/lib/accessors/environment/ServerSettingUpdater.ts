import type { IServerSettingUpdater } from '@rocket.chat/apps-engine/definition/accessors';
import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';

import type { HostClient } from '../../host';

export class ServerSettingUpdater implements IServerSettingUpdater {
	constructor(private readonly host: HostClient) {}

	public async updateOne(setting: ISetting): Promise<void> {
		await this.host.request('serverSetting.updateOne', { setting });
	}

	public async incrementValue(id: ISetting['id'], value = 1): Promise<void> {
		await this.host.request('serverSetting.incrementValue', { id, value });
	}
}
