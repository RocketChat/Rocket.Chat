import type { IXmppForm, IXmppFormSubscription } from '@rocket.chat/core-typings';
import type { DeleteResult, Document, FindCursor, FindOptions, UpdateResult } from 'mongodb';

import type { FindPaginated, IBaseModel } from './IBaseModel';
import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';

export interface IXmppFormsModel extends IBaseModel<IXmppForm> {
	/** The forms whose title or slug contains the text, every one when there is no text */
	findPaginatedByText<T extends Document = IXmppForm, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		text: string | undefined,
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;
	/** Every form, by title */
	findAllByTitle<T extends Document = IXmppForm>(options?: FindOptions<T>): FindCursor<T>;
	findOneBySlug<T extends Document = IXmppForm>(slug: string, options?: FindOptions<T>): Promise<T | null>;
	/** The forms whose completed forms land in the room, by title */
	findByRoomId<T extends Document = IXmppForm>(rid: string, options?: FindOptions<T>): FindCursor<T>;
	/** The forms a remote entity with this bare JID is subscribed to */
	findBySubscriberBareJid<T extends Document = IXmppForm>(bareJid: string, options?: FindOptions<T>): FindCursor<T>;
	/** Changes what a form asks and where its completed forms land, under a new template item id */
	updateDefinitionById(
		_id: string,
		definition: Pick<IXmppForm, 'title' | 'rid' | 'fields'> & { description?: string },
		updatedBy: IXmppForm['updatedBy'],
	): Promise<IXmppForm | null>;
	/** Adds the subscription unless its JID holds one or the form holds `max` already; whether it was added */
	addSubscriptionById(_id: string, subscription: IXmppFormSubscription, max: number): Promise<UpdateResult>;
	/** Removes the subscription of this JID, or the one `subid` names */
	removeSubscriptionById(_id: string, jid: string, subid?: string): Promise<UpdateResult>;
	removeFormById(_id: string): Promise<DeleteResult>;
}
