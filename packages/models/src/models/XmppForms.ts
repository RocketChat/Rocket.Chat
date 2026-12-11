import type { IXmppForm, IXmppFormSubscription } from '@rocket.chat/core-typings';
import type { DocumentWithProjection, FindOptionsWithProjection, FindPaginated, IXmppFormsModel } from '@rocket.chat/model-typings';
import { escapeRegExp } from '@rocket.chat/tools';
import type { Db, DeleteResult, Document, FindCursor, FindOptions, IndexDescription, UpdateResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class XmppFormsRaw extends BaseRaw<IXmppForm> implements IXmppFormsModel {
	constructor(db: Db) {
		super(db, 'xmpp_forms');
	}

	protected override modelIndexes(): IndexDescription[] {
		return [{ key: { slug: 1 }, unique: true }, { key: { rid: 1 } }, { key: { 'subscriptions.bareJid': 1 }, sparse: true }];
	}

	findPaginatedByText<T extends Document = IXmppForm, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		text: string | undefined,
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const pattern = text && { $regex: escapeRegExp(text), $options: 'i' };
		return this.findPaginated<T, O>(pattern ? { $or: [{ title: pattern }, { slug: pattern }] } : {}, options);
	}

	findAllByTitle<T extends Document = IXmppForm>(options?: FindOptions<T>): FindCursor<T> {
		return this.find<T>({}, { ...options, sort: { title: 1 } });
	}

	findOneBySlug<T extends Document = IXmppForm>(slug: string, options?: FindOptions<T>): Promise<T | null> {
		return this.findOne<T>({ slug }, options);
	}

	findByRoomId<T extends Document = IXmppForm>(rid: string, options?: FindOptions<T>): FindCursor<T> {
		return this.find<T>({ rid }, { ...options, sort: { title: 1 } });
	}

	findBySubscriberBareJid<T extends Document = IXmppForm>(bareJid: string, options?: FindOptions<T>): FindCursor<T> {
		return this.find<T>({ 'subscriptions.bareJid': bareJid }, options);
	}

	updateDefinitionById(
		_id: string,
		{ title, description, rid, fields }: Pick<IXmppForm, 'title' | 'rid' | 'fields'> & { description?: string },
		updatedBy: IXmppForm['updatedBy'],
	): Promise<IXmppForm | null> {
		return this.findOneAndUpdate(
			{ _id },
			{
				$set: { title, rid, fields, updatedBy, ...(description && { description }) },
				...(!description && { $unset: { description: 1 } }),
				$inc: { version: 1 },
			},
			{ returnDocument: 'after' },
		);
	}

	addSubscriptionById(_id: string, subscription: IXmppFormSubscription, max: number): Promise<UpdateResult> {
		return this.updateOne(
			{ _id, 'subscriptions.jid': { $ne: subscription.jid }, [`subscriptions.${max - 1}`]: { $exists: false } },
			{ $push: { subscriptions: subscription } },
		);
	}

	removeSubscriptionById(_id: string, jid: string, subid?: string): Promise<UpdateResult> {
		return this.updateOne({ _id }, { $pull: { subscriptions: { jid, ...(subid && { subid }) } } });
	}

	removeFormById(_id: string): Promise<DeleteResult> {
		return this.deleteOne({ _id });
	}
}
