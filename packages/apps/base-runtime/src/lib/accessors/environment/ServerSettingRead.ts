import type { IServerSettingRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';

import type { HostClient } from '../../host';

export class ServerSettingRead implements IServerSettingRead {
	constructor(private readonly host: HostClient) {}

	public getOneById(id: string): Promise<ISetting> {
		return this.host.request('serverSetting.getOneById', { id }) as Promise<ISetting>;
	}

	public async getValueById(id: string): Promise<any> {
		const set = await this.host.request('serverSetting.getOneById', { id });

		// The host accessor checks `typeof set === 'undefined'`, but across the RPC boundary an
		// absent (undefined) host return is serialized as null, so both must be treated as "not found".
		if (set === undefined || set === null) {
			throw new Error(`No Server Setting found, or it is unaccessible, by the id of "${id}".`);
		}

		if (set.value === undefined || set.value === null) {
			return set.packageValue;
		}

		return set.value;
	}

	public getAll(): Promise<IterableIterator<ISetting>> {
		throw new Error('Method not implemented.');
	}

	public isReadableById(id: string): Promise<boolean> {
		return this.host.request('serverSetting.isReadableById', { id }) as Promise<boolean>;
	}
}
