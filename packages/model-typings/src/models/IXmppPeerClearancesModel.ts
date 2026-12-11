import type { IAbacAttributeDefinition, IXmppPeerClearance } from '@rocket.chat/core-typings';
import type { DeleteResult, Document, FindCursor } from 'mongodb';

import type { FindPaginated, IBaseModel } from './IBaseModel';
import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';

export interface IXmppPeerClearancesModel extends IBaseModel<IXmppPeerClearance> {
	findAll(): Promise<IXmppPeerClearance[]>;
	/** The clearances whose domain contains the text, every one when there is no text */
	findPaginatedByDomainText<T extends Document = IXmppPeerClearance, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		text: string | undefined,
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;
	findOneByDomain(domain: string): Promise<IXmppPeerClearance | null>;
	setByDomain(
		domain: string,
		abacAttributes: IAbacAttributeDefinition[],
		updatedBy: IXmppPeerClearance['updatedBy'],
	): Promise<IXmppPeerClearance | null>;
	removeByDomain(domain: string): Promise<DeleteResult>;
}
