import type { IAbacAttributeDefinition, IXmppPeerClearance } from '@rocket.chat/core-typings';
import type { IXmppPeerClearancesModel } from '@rocket.chat/model-typings';
import type { Db, DeleteResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class XmppPeerClearancesRaw extends BaseRaw<IXmppPeerClearance> implements IXmppPeerClearancesModel {
	constructor(db: Db) {
		super(db, 'xmpp_peer_clearances');
	}

	findAll(): Promise<IXmppPeerClearance[]> {
		return this.find({}, { sort: { _id: 1 } }).toArray();
	}

	findOneByDomain(domain: string): Promise<IXmppPeerClearance | null> {
		return this.findOneById(domain);
	}

	setByDomain(
		domain: string,
		abacAttributes: IAbacAttributeDefinition[],
		updatedBy: IXmppPeerClearance['updatedBy'],
	): Promise<IXmppPeerClearance | null> {
		return this.findOneAndUpdate(
			{ _id: domain },
			{ $set: { abacAttributes, updatedBy } },
			{ upsert: true, returnDocument: 'after' },
		);
	}

	removeByDomain(domain: string): Promise<DeleteResult> {
		return this.deleteOne({ _id: domain });
	}
}
