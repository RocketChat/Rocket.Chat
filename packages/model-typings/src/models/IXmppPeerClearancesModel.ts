import type { IAbacAttributeDefinition, IXmppPeerClearance } from '@rocket.chat/core-typings';
import type { DeleteResult } from 'mongodb';

import type { IBaseModel } from './IBaseModel';

export interface IXmppPeerClearancesModel extends IBaseModel<IXmppPeerClearance> {
	findAll(): Promise<IXmppPeerClearance[]>;
	findOneByDomain(domain: string): Promise<IXmppPeerClearance | null>;
	setByDomain(
		domain: string,
		abacAttributes: IAbacAttributeDefinition[],
		updatedBy: IXmppPeerClearance['updatedBy'],
	): Promise<IXmppPeerClearance | null>;
	removeByDomain(domain: string): Promise<DeleteResult>;
}
