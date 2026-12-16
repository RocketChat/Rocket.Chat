import type { IPersistence } from '@rocket.chat/apps-engine/definition/accessors';
import type { RocketChatAssociationRecord } from '@rocket.chat/apps-engine/definition/metadata';

import type { HostClient } from '../host';

export class Persistence implements IPersistence {
	constructor(private readonly host: HostClient) {}

	public create(data: object): Promise<string> {
		return this.host.request('persistence.create', { data }) as Promise<string>;
	}

	public createWithAssociation(data: object, association: RocketChatAssociationRecord): Promise<string> {
		return this.host.request('persistence.createWithAssociations', { data, associations: new Array(association) }) as Promise<string>;
	}

	public createWithAssociations(data: object, associations: Array<RocketChatAssociationRecord>): Promise<string> {
		return this.host.request('persistence.createWithAssociations', { data, associations }) as Promise<string>;
	}

	public update(id: string, data: object, upsert = false): Promise<string> {
		return this.host.request('persistence.update', { id, data, upsert }) as Promise<string>;
	}

	public updateByAssociation(association: RocketChatAssociationRecord, data: object, upsert = false): Promise<string> {
		return this.host.request('persistence.updateByAssociations', { associations: new Array(association), data, upsert }) as Promise<string>;
	}

	public updateByAssociations(associations: Array<RocketChatAssociationRecord>, data: object, upsert = false): Promise<string> {
		return this.host.request('persistence.updateByAssociations', { associations, data, upsert }) as Promise<string>;
	}

	public remove(id: string): Promise<object> {
		return this.host.request('persistence.remove', { id }) as Promise<object>;
	}

	public removeByAssociation(association: RocketChatAssociationRecord): Promise<Array<object>> {
		return this.host.request('persistence.removeByAssociations', { associations: new Array(association) }) as Promise<Array<object>>;
	}

	public removeByAssociations(associations: Array<RocketChatAssociationRecord>): Promise<Array<object>> {
		return this.host.request('persistence.removeByAssociations', { associations }) as Promise<Array<object>>;
	}
}
