import type { IPersistenceRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { RocketChatAssociationRecord } from '@rocket.chat/apps-engine/definition/metadata';

import type { HostClient } from '../../host';

export class PersistenceRead implements IPersistenceRead {
	constructor(private readonly host: HostClient) {}

	public read(id: string): Promise<object> {
		return this.host.request('persistence.readById', { id }) as Promise<object>;
	}

	public readByAssociation(association: RocketChatAssociationRecord): Promise<Array<object>> {
		return this.host.request('persistence.readByAssociations', { associations: new Array(association) }) as Promise<Array<object>>;
	}

	public readByAssociations(associations: Array<RocketChatAssociationRecord>): Promise<Array<object>> {
		return this.host.request('persistence.readByAssociations', { associations }) as Promise<Array<object>>;
	}
}
