import type {
	ILivechatDepartment,
	IMessage,
	IRoom,
	IUser,
	MessageTypesValues,
	RocketChatRecordDeleted,
	MessageAttachment,
	IMessageWithPendingFileImport,
	DeepWritable,
} from '@rocket.chat/core-typings';
import type {
	FindPaginated,
	IMessagesModel,
	DocumentWithProjection,
	FindOptionsWithProjection,
	MessageSearchCriteria,
} from '@rocket.chat/model-typings';
import type { PaginatedRequest } from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';
import type {
	AggregationCursor,
	ClientSession,
	Collection,
	CountDocumentsOptions,
	AggregateOptions,
	FindCursor,
	Db,
	Filter,
	FindOptions,
	IndexDescription,
	InsertOneResult,
	DeleteResult,
	UpdateResult,
	Document,
	UpdateFilter,
	WithId,
} from 'mongodb';

import { readSecondaryPreferred } from '../database/database';
import { BaseRaw, type TrashStore } from './BaseRaw';

export class MessagesRaw extends BaseRaw<IMessage> implements IMessagesModel {
	constructor(db: Db, trash?: TrashStore<RocketChatRecordDeleted<IMessage>>) {
		super(db, 'message', trash);
	}

	protected override modelIndexes(): IndexDescription[] {
		return [
			{ key: { rid: 1, ts: 1, _updatedAt: 1 } },
			{ key: { rid: 1, _updatedAt: 1, _hidden: 1 } },
			{ key: { ts: 1 } },
			{ key: { 'u._id': 1 } },
			{ key: { editedAt: 1 }, sparse: true },
			{ key: { 'editedBy._id': 1 }, sparse: true },
			{ key: { 'rid': 1, 't': 1, 'u._id': 1 } },
			{ key: { expireAt: 1 }, expireAfterSeconds: 0 },
			// The text index on `msg` is managed at startup by `ensureMessagesTextIndex`
			// because its shape is controlled by the `USE_ROOM_SEARCH_INDEX` env var
			// (default `{ msg: 'text' }` vs. room-scoped `{ rid: 1, msg: 'text' }`).
			{ key: { 'file._id': 1 }, sparse: true },
			{ key: { 'files._id': 1 }, sparse: true },
			{ key: { 'mentions.username': 1 }, sparse: true },
			{ key: { pinned: 1 }, sparse: true },
			{ key: { location: '2dsphere' } },
			{ key: { slackTs: 1, slackBotId: 1 }, sparse: true },
			{ key: { unread: 1 }, sparse: true },
			{ key: { rid: 1, unread: 1, ts: 1, tmid: 1, tshow: 1 }, partialFilterExpression: { unread: { $exists: true } } },
			{ key: { 'pinnedBy._id': 1 }, sparse: true },
			{ key: { 'starred._id': 1 }, sparse: true },

			// discussions
			{ key: { drid: 1 }, sparse: true },

			// threads
			{ key: { tmid: 1 }, sparse: true },
			{ key: { tcount: 1, tlm: 1 }, sparse: true },
			{ key: { rid: 1, tlm: -1 }, partialFilterExpression: { tcount: { $exists: true } } }, // used for the List Threads
			{ key: { rid: 1, tcount: 1 } }, // used for the List Threads Count

			// livechat
			{ key: { 'navigation.token': 1 }, sparse: true },

			{ key: { 'federation.eventId': 1 }, sparse: true },
			{ key: { t: 1 }, sparse: true },
		];
	}

	findVisibleByRoomIdsAndSearchCriteria<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomIds: IRoom['_id'] | IRoom['_id'][],
		criteria: MessageSearchCriteria,
		excludeAlgorithm: NonNullable<IMessage['content']>['algorithm'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const { from, mention, starredBy, hasUrl, pinned, hasLocation, label, fileDescription, fileTitle, date, pattern, text } = criteria;
		const query: Filter<IMessage> = {
			'rid': Array.isArray(roomIds) ? { $in: roomIds } : roomIds,
			't': { $ne: 'rm' },
			'_hidden': { $ne: true },
			'content.algorithm': { $ne: excludeAlgorithm },
			...(from && { 'u.username': { $regex: from, $options: 'i' } }),
			...(mention && { 'mentions.username': { $regex: mention, $options: 'i' } }),
			...(starredBy && { 'starred._id': starredBy }),
			...(hasUrl && { 'urls.0': { $exists: true } }),
			...(pinned && { pinned }),
			...(hasLocation && { location: { $exists: true } }),
			...(label && { 'attachments.0.labels': { $regex: label, $options: 'i' } }),
			...(fileDescription && { 'attachments.description': { $regex: fileDescription, $options: 'i' } }),
			...(fileTitle && { 'attachments.title': { $regex: fileTitle, $options: 'i' } }),
			...(pattern && { msg: { $regex: pattern.value, $options: pattern.flags } }),
			...(text && { $text: { $search: text } }),
		};

		if (date) {
			query.ts = {
				...(date.start && { $gte: date.start }),
				...(date.before && { $lt: date.before }),
				...(date.through && { $lte: date.through }),
			};
		}

		return this.find<T, O>(query, options);
	}

	findVisibleByMentionAndRoomId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: IUser['username'],
		rid: IRoom['_id'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IMessage> = {
			'_hidden': { $ne: true },
			'mentions.username': username,
			rid,
		};

		return this.find<T, O>(query, options);
	}

	findPaginatedVisibleByMentionAndRoomId<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(username: IUser['username'], rid: IRoom['_id'], options?: O): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const query: Filter<IMessage> = {
			'_hidden': { $ne: true },
			'mentions.username': username,
			rid,
		};

		return this.findPaginated<T, O>(query, options);
	}

	findStarredByUserAtRoom<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: IUser['_id'],
		roomId: IRoom['_id'],
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const query: Filter<IMessage> = {
			'_hidden': { $ne: true },
			'starred._id': userId,
			'rid': roomId,
		};

		return this.findPaginated<T, O>(query, options);
	}

	findPaginatedByRoomIdAndType<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: IRoom['_id'],
		type: IMessage['t'],
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const query = {
			rid: roomId,
			t: type,
		};

		return this.findPaginated<T, O>(query, options);
	}

	findDiscussionsByIdsAndText<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		drids: IRoom['_id'][],
		text: string,
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const query: Filter<IMessage> = {
			drid: { $in: drids },
			msg: new RegExp(escapeRegExp(text), 'i'),
		};

		return this.findPaginated<T, O>(query, options);
	}

	findAllNumberOfTransferredRooms({
		start,
		end,
		departmentId,
		onlyCount,
		options,
	}: {
		start: Date;
		end: Date;
		departmentId?: ILivechatDepartment['_id'];
		onlyCount: true;
		options?: PaginatedRequest;
	}): AggregationCursor<{ total: number }>;

	findAllNumberOfTransferredRooms({
		start,
		end,
		departmentId,
		onlyCount,
		options,
	}: {
		start: Date;
		end: Date;
		departmentId?: ILivechatDepartment['_id'];
		onlyCount?: false;
		options?: PaginatedRequest;
	}): AggregationCursor<{ _id: string | null; numberOfTransferredRooms: number }>;

	findAllNumberOfTransferredRooms({
		start,
		end,
		departmentId,
		onlyCount = false,
		options = {},
	}: {
		start: Date;
		end: Date;
		departmentId?: ILivechatDepartment['_id'];
		onlyCount?: boolean;
		options?: PaginatedRequest;
	}): AggregationCursor<{ total: number }> | AggregationCursor<{ _id: string | null; numberOfTransferredRooms: number }> {
		// FIXME: aggregation type definitions
		const match = {
			$match: {
				t: 'livechat_transfer_history',
				ts: { $gte: new Date(start), $lte: new Date(end) },
			},
		};
		const lookup = {
			$lookup: {
				from: 'rocketchat_room',
				localField: 'rid',
				foreignField: '_id',
				as: 'room',
			},
		};
		const unwind = {
			$unwind: {
				path: '$room',
				preserveNullAndEmptyArrays: true,
			},
		};
		const group = {
			$group: {
				_id: {
					_id: null,
					departmentId: '$room.departmentId',
				},
				numberOfTransferredRooms: { $sum: 1 },
			},
		};
		const project = {
			$project: {
				_id: { $ifNull: ['$_id.departmentId', null] },
				numberOfTransferredRooms: 1,
			},
		};
		const firstParams: Exclude<Parameters<Collection<IMessage>['aggregate']>[0], undefined> = [match, lookup, unwind];
		if (departmentId) {
			firstParams.push({
				$match: {
					'room.departmentId': departmentId,
				},
			});
		}
		const sort = { $sort: options.sort || { name: 1 } };
		const params = [...firstParams, group, project, sort];
		if (onlyCount) {
			params.push({ $count: 'total' });
			return this.aggregate<{ total: number }>(params, { readPreference: readSecondaryPreferred() });
		}
		if (options.offset) {
			params.push({ $skip: options.offset });
		}
		if (options.count) {
			params.push({ $limit: options.count });
		}
		return this.aggregate<{ _id: string | null; numberOfTransferredRooms: number }>(params, {
			allowDiskUse: true,
			readPreference: readSecondaryPreferred(),
		});
	}

	getTotalOfMessagesSentByDate({ start, end, options = {} }: { start: Date; end: Date; options?: PaginatedRequest }): Promise<any[]> {
		const params: Exclude<Parameters<Collection<IMessage>['aggregate']>[0], undefined> = [
			{ $match: { t: { $exists: false }, ts: { $gte: start, $lte: end } } },
			{
				$group: {
					_id: {
						rid: '$rid',
						date: {
							$dateToString: { format: '%Y%m%d', date: '$ts' },
						},
					},
					messages: { $sum: 1 },
				},
			},
			{
				$group: {
					_id: '$_id.rid',
					data: {
						$push: {
							date: '$_id.date',
							messages: '$messages',
						},
					},
				},
			},
			{
				$lookup: {
					from: 'rocketchat_room',
					localField: '_id',
					foreignField: '_id',
					as: 'room',
				},
			},
			{
				$unwind: {
					path: '$room',
				},
			},
			{
				$project: {
					data: '$data',
					room: {
						_id: '$room._id',
						name: {
							$cond: [{ $ifNull: ['$room.fname', false] }, '$room.fname', '$room.name'],
						},
						t: '$room.t',
						usernames: {
							$cond: [{ $ifNull: ['$room.usernames', false] }, '$room.usernames', []],
						},
					},
					type: 'messages',
				},
			},
			{
				$unwind: {
					path: '$data',
				},
			},
			{
				$project: {
					_id: 0,
					date: '$data.date',
					room: 1,
					type: 1,
					messages: '$data.messages',
				},
			},
		];
		if (options.sort) {
			params.push({ $sort: options.sort });
		}
		if (options.count) {
			params.push({ $limit: options.count });
		}
		return this.aggregate(params, { allowDiskUse: true, readPreference: readSecondaryPreferred() }).toArray();
	}

	findLivechatClosedMessages<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		searchTerm?: string,
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		return this.findPaginated<T, O>(
			{
				rid,
				$or: [{ t: { $exists: false } }, { t: 'livechat-close' }],
				...(searchTerm && { msg: new RegExp(escapeRegExp(searchTerm), 'ig') }),
			},
			options,
		);
	}

	findLivechatClosingMessage<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>(
			{
				rid,
				t: 'livechat-close',
			},
			options,
		);
	}

	findVisibleByRoomIdNotContainingTypesBeforeTs<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomId: IRoom['_id'],
		types: IMessage['t'][],
		ts: Date,
		showSystemMessages: boolean,
		options?: O,
		showThreadMessages = true,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IMessage> = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			ts: { $lt: ts },
			...(!showThreadMessages && {
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			}),
		};

		if (types.length > 0) {
			query.t = { $nin: types };
		}

		if (!showSystemMessages) {
			query.t = { $exists: false };
		}

		return this.find<T, O>(query, options);
	}

	findLivechatMessagesWithoutTypes<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		ignoredTypes: IMessage['t'][],
		showSystemMessages: boolean,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IMessage> = {
			rid,
		};

		if (ignoredTypes.length > 0) {
			query.t = { $nin: ignoredTypes };
		}

		if (!showSystemMessages) {
			query.t = { $exists: false };
		}

		return this.find<T, O>(query, options);
	}

	async setBlocksById(_id: string, blocks: Required<IMessage>['blocks']): Promise<void> {
		await this.updateOne(
			{ _id },
			{
				$set: {
					blocks,
				},
			},
		);
	}

	async countRoomsWithStarredMessages(options: AggregateOptions): Promise<number> {
		const queryResult = await this.aggregate<{ _id: null; total: number }>(
			[
				{ $match: { 'starred._id': { $exists: true } } },
				{ $group: { _id: '$rid' } },
				{
					$group: {
						_id: null,
						total: { $sum: 1 },
					},
				},
			],
			options,
		).next();

		return queryResult?.total || 0;
	}

	async countRoomsWithMessageType(type: IMessage['t'], options: AggregateOptions): Promise<number> {
		const queryResult = await this.aggregate<{ _id: null; total: number }>(
			[
				{ $match: { t: type } },
				{ $group: { _id: '$rid' } },
				{
					$group: {
						_id: null,
						total: { $sum: 1 },
					},
				},
			],
			options,
		).next();

		return queryResult?.total || 0;
	}

	async countByType(type: IMessage['t'], options: CountDocumentsOptions): Promise<number> {
		return this.countDocuments({ t: type }, options);
	}

	async countRoomsWithPinnedMessages(options: AggregateOptions): Promise<number> {
		const queryResult = await this.aggregate<{ _id: null; total: number }>(
			[
				{ $match: { pinned: true } },
				{ $group: { _id: '$rid' } },
				{
					$group: {
						_id: null,
						total: { $sum: 1 },
					},
				},
			],
			options,
		).next();

		return queryResult?.total || 0;
	}

	countPinned(options?: CountDocumentsOptions): Promise<number> {
		const query: Filter<IMessage> = {
			t: { $ne: 'rm' as MessageTypesValues },
			_hidden: { $ne: true },
			pinned: true,
		};

		return this.countDocuments(query, options);
	}

	findPaginatedPinnedByRoom<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: IMessage['rid'],
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const query: Filter<IMessage> = {
			t: { $ne: 'rm' },
			_hidden: { $ne: true },
			pinned: true,
			rid: roomId,
		};

		return this.findPaginated<T, O>(query, options);
	}

	countStarred(options?: CountDocumentsOptions): Promise<number> {
		const query: Filter<IMessage> = {
			'_hidden': { $ne: true },
			'starred._id': { $exists: true },
		};

		return this.countDocuments(query, options);
	}

	async setFederationReactionEventId(username: string, _id: string, reaction: string, federationEventId: string): Promise<void> {
		await this.updateOne(
			{ _id },
			{
				$set: {
					[`reactions.${reaction}.federationReactionEventIds.${federationEventId}`]: username,
				} as any,
			},
		);
	}

	async unsetFederationReactionEventId(federationEventId: string, _id: string, reaction: string): Promise<void> {
		await this.updateOne(
			{ _id },
			{
				$unset: {
					[`reactions.${reaction}.federationReactionEventIds.${federationEventId}`]: 1,
				},
			},
		);
	}

	async findOneByFederationId(federationEventId: string): Promise<IMessage | null> {
		return this.findOne({ 'federation.eventId': federationEventId });
	}

	setMatrixReplacement(
		message: IMessage & { federation: NonNullable<IMessage['federation']> },
		replacement: NonNullable<IMessage['federation']>['replacement'],
	): Promise<IMessage | null> {
		return this.findOneAndUpdate(
			{
				'_id': message._id,
				'rid': message.rid,
				'u._id': message.u._id,
				't': 'e2e',
				'msg': '',
				'_hidden': { $ne: true },
				'editedAt': { $exists: false },
				'content.algorithm': 'm.megolm.v1.aes-sha2',
				'federation.eventId': message.federation.eventId,
				'federation.sender': message.federation.sender,
				'federation.replacementRevision': message.federation.replacementRevision ?? { $exists: false },
			},
			{
				$inc: { 'federation.replacementRevision': 1 },
				...(replacement ? { $set: { 'federation.replacement': replacement } } : { $unset: { 'federation.replacement': 1 as const } }),
			},
			{ returnDocument: 'after' },
		);
	}

	async findLatestFederationThreadMessageByTmid(tmid: string, messageId: IMessage['_id']): Promise<IMessage | null> {
		return this.findOne(
			{
				'_id': { $ne: messageId },
				tmid,
				'federation.eventId': { $exists: true },
			},
			{
				sort: { ts: -1 },
			},
		);
	}

	async setFederationEventIdById(_id: string, federationEventId: string): Promise<void> {
		await this.updateOne(
			{ _id },
			{
				$set: {
					'federation.eventId': federationEventId,
				},
			},
		);
	}

	countProjectedMatrixReply(tmid: string, rid: string, ts: Date, session: ClientSession) {
		return this.updateOne({ _id: tmid, rid, t: 'e2e', _hidden: { $ne: true } }, { $inc: { tcount: 1 }, $max: { tlm: ts } }, { session });
	}

	private pendingMatrixMessageFilter(message: IMessage): Filter<IMessage> {
		return {
			'_id': message._id,
			'rid': message.rid,
			'u._id': message.u._id,
			'u.username': message.u.username,
			'ts': message.ts,
			't': 'e2e',
			'e2e': 'pending',
			'msg': '',
			'content': message.content,
			'tmid': message.tmid ?? { $exists: false },
			'tshow': message.tshow === true ? true : { $exists: false },
			'_hidden': { $ne: true },
			'editedAt': { $exists: false },
			'federation': { $exists: false },
		};
	}

	setPendingMatrixEnvelope(message: IMessage, federation: NonNullable<IMessage['federation']>, options: { session: ClientSession }) {
		return this.updateOne(this.pendingMatrixMessageFilter(message), { $set: { federation } }, options);
	}

	/** A rejected draft must not enter the deleted-message archive. */
	async removePendingMatrixMessage(message: IMessage, session: ClientSession) {
		const result = await this.bulkWrite([{ deleteOne: { filter: this.pendingMatrixMessageFilter(message) } }], { session });
		return result.deletedCount === 1;
	}

	removeByRoomId(roomId: string): Promise<DeleteResult> {
		return this.deleteMany({ rid: roomId }, { bulkTrash: true });
	}

	setReactions(messageId: string, reactions: IMessage['reactions']): Promise<UpdateResult> {
		return this.updateOne({ _id: messageId }, { $set: { reactions } });
	}

	setRoomIdByToken(token: string, rid: string): Promise<UpdateResult | Document> {
		return this.updateMany(
			{
				'navigation.token': token,
				// @ts-expect-error - mongo allows it, but types don't :(
				'rid': null,
			},
			{
				$set: {
					rid,
				},
			},
		);
	}

	unsetReactions(messageId: string): Promise<UpdateResult> {
		return this.updateOne({ _id: messageId }, { $unset: { reactions: 1 } });
	}

	addTranslations(messageId: string, translations: Record<string, string>, providerName: string): Promise<UpdateResult> {
		const updateObj: DeepWritable<UpdateFilter<IMessage>['$set']> = { translationProvider: providerName };
		Object.keys(translations).forEach((key) => {
			const translation = translations[key];
			updateObj[`translations.${key}`] = translation;
		});
		return this.updateOne({ _id: messageId }, { $set: updateObj });
	}

	addAttachmentTranslations(messageId: string, attachmentIndex: string, translations: Record<string, string>): Promise<UpdateResult> {
		const updateObj: DeepWritable<UpdateFilter<IMessage>['$set']> = {};
		Object.keys(translations).forEach((key) => {
			const translation = translations[key];
			updateObj[`attachments.${attachmentIndex}.translations.${key}`] = translation;
		});
		return this.updateOne({ _id: messageId }, { $set: updateObj });
	}

	setImportFileRocketChatAttachment(
		importFileId: string,
		rocketChatUrl: string,
		attachment: MessageAttachment,
	): Promise<UpdateResult | Document> {
		const query = {
			'_importFile.id': importFileId,
		};

		return this.updateMany(query, {
			$set: {
				'_hidden': false,
				'_importFile.rocketChatUrl': rocketChatUrl,
				'_importFile.downloaded': true,
			},
			$addToSet: {
				attachments: attachment,
			},
		});
	}

	countVisibleByRoomIdBetweenTimestampsInclusive(roomId: string, afterTimestamp: Date, beforeTimestamp: Date): Promise<number> {
		const query = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			ts: {
				$gte: afterTimestamp,
				$lte: beforeTimestamp,
			},
		};

		return this.countDocuments(query);
	}

	// FIND
	findByMention<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = { 'mentions.username': username };

		return this.find<T, O>(query, options);
	}

	findFilesByUserId(userId: string, options: FindOptions<IMessage> = {}): FindCursor<Pick<IMessage, 'file' | 'files'>> {
		const query = {
			'u._id': userId,
			'$or': [{ 'file._id': { $exists: true } }, { 'files._id': { $exists: true } }],
		};
		return this.find(query, { projection: { 'file._id': 1, 'files._id': 1 }, ...options });
	}

	findFilesByRoomIdPinnedTimestampAndUsers<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		rid: string,
		excludePinned: boolean,
		ignoreDiscussion = true,
		ts: Filter<IMessage>['ts'],
		users: string[] = [],
		ignoreThreads = true,
		excludeIds: string[] = [],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IMessage> = {
			rid,
			ts,
			$or: [
				{
					'file._id': { $exists: true },
				},
				{
					'files._id': { $exists: true },
				},
			],
			...(excludePinned ? { pinned: { $ne: true } } : {}),
			...(ignoreThreads ? { tmid: { $exists: false }, tcount: { $exists: false } } : {}),
			...(ignoreDiscussion ? { drid: { $exists: false } } : {}),
			...(users.length ? { 'u.username': { $in: users } } : {}),
			...(excludeIds.length ? { _id: { $nin: excludeIds } } : {}),
		};

		return this.find<T, O>(query, options);
	}

	findDiscussionByRoomIdPinnedTimestampAndUsers<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		rid: string,
		excludePinned: boolean,
		ts: Filter<IMessage>['ts'],
		users: string[] = [],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IMessage> = {
			rid,
			ts,
			drid: { $exists: true },
			...(excludePinned ? { pinned: { $ne: true } } : {}),
			...(users.length ? { 'u.username': { $in: users } } : {}),
		};

		return this.find<T, O>(query, options);
	}

	findVisibleByRoomId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_hidden: {
				$ne: true,
			},

			rid,
		};

		return this.find<T, O>(query, options);
	}

	findVisibleByIds<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		ids: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_id: { $in: ids },
			_hidden: {
				$ne: true,
			},
		};

		return this.find<T, O>(query, options);
	}

	findVisibleThreadByThreadId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		tmid: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_hidden: {
				$ne: true,
			},

			tmid,
		};

		return this.find<T, O>(query, options);
	}

	findVisibleByRoomIdNotContainingTypes<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(roomId: string, types: MessageTypesValues[], options?: O, showThreadMessages = true): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IMessage> = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			...(!showThreadMessages && {
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			}),
			...(Array.isArray(types) &&
				types.length > 0 && {
					t: { $nin: types },
				}),
		};

		return this.find<T, O>(query, options);
	}

	findDiscussionRoomIdsContainingTypes(types: MessageTypesValues[]): Promise<IRoom['_id'][]> {
		return this.aggregate<{ _id: IRoom['_id'] }>([
			{ $match: { t: { $in: types } } },
			{ $group: { _id: '$rid' } },
			{
				$lookup: {
					from: 'rocketchat_room',
					localField: '_id',
					foreignField: '_id',
					pipeline: [{ $match: { prid: { $exists: true } } }, { $project: { _id: 1 } }],
					as: 'discussion',
				},
			},
			{ $match: { discussion: { $ne: [] } } },
		])
			.map(({ _id }) => _id)
			.toArray();
	}

	countVisibleByRoomIdContainingTypes(roomId: string, types: MessageTypesValues[]): Promise<number> {
		const query: Filter<IMessage> = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			t: { $in: types },
		};

		return this.countDocuments(query);
	}

	findVisibleByRoomIdAfterTimestamp<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		timestamp: Date,
		showThreadMessages = true,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			ts: {
				$gt: timestamp,
			},
			...(!showThreadMessages && {
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			}),
		};

		return this.find<T, O>(query, options);
	}

	findForUpdates<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: IMessage['rid'],
		{ updatedAt, minTs }: { updatedAt: { $lt: Date } | { $gt: Date }; minTs?: Date },
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			rid: roomId,
			_hidden: { $ne: true },
			_updatedAt: updatedAt,
			...(minTs && { ts: { $gte: minTs } }),
		};

		return this.find<T, O>(query, options);
	}

	findVisibleByRoomIdBeforeTimestamp<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		timestamp: Date,
		showThreadMessages = true,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			ts: {
				$lt: timestamp,
			},
			...(!showThreadMessages && {
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			}),
		};

		return this.find<T, O>(query, options);
	}

	findVisibleByRoomIdBeforeTimestampNotContainingTypes<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomId: string,
		timestamp: Date,
		types: MessageTypesValues[],
		options?: O,
		showThreadMessages = true,
		inclusive = false,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			ts: {
				[inclusive ? '$lte' : '$lt']: timestamp,
			},
			...(!showThreadMessages && {
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			}),
			...(Array.isArray(types) &&
				types.length > 0 && {
					t: { $nin: types },
				}),
		};

		return this.find<T, O>(query, options);
	}

	findVisibleByRoomIdBetweenTimestampsNotContainingTypes<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomId: string,
		afterTimestamp: Date,
		beforeTimestamp: Date,
		types: MessageTypesValues[],
		options?: O,
		showThreadMessages = true,
		inclusive = false,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			ts: {
				[inclusive ? '$gte' : '$gt']: afterTimestamp,
				[inclusive ? '$lte' : '$lt']: beforeTimestamp,
			},
			...(!showThreadMessages && {
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			}),
			...(Array.isArray(types) &&
				types.length > 0 && {
					t: { $nin: types },
				}),
		};

		return this.find<T, O>(query, options);
	}

	countVisibleByRoomIdBetweenTimestampsNotContainingTypes(
		roomId: string,
		afterTimestamp: Date,
		beforeTimestamp: Date,
		types: MessageTypesValues[],
		showThreadMessages = true,
		inclusive = false,
	): Promise<number> {
		const query = {
			_hidden: {
				$ne: true,
			},
			rid: roomId,
			ts: {
				[inclusive ? '$gte' : '$gt']: afterTimestamp,
				[inclusive ? '$lte' : '$lt']: beforeTimestamp,
			},
			...(!showThreadMessages && {
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			}),
			...(Array.isArray(types) &&
				types.length > 0 && {
					t: { $nin: types },
				}),
		};

		return this.countDocuments(query);
	}

	async getLastTimestamp(options: FindOptions<IMessage> = { projection: { _id: 0, ts: 1 } }): Promise<Date | undefined> {
		options.sort = { ts: -1 };
		options.limit = 1;
		const [message] = await this.find({}, options).toArray();
		return message?.ts;
	}

	findByRoomIdAndMessageIds<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		messageIds: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			rid,
			_id: {
				$in: messageIds,
			},
		};

		return this.find<T, O>(query, options);
	}

	findOneBySlackBotIdAndSlackTs(slackBotId: string, slackTs: Date): Promise<IMessage | null> {
		const query = {
			slackBotId,
			slackTs,
		};

		return this.findOne(query);
	}

	findOneBySlackTs(slackTs: Date): Promise<IMessage | null> {
		const query = { slackTs };

		return this.findOne(query);
	}

	findOneByRoomIdAndMessageId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		messageId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			rid,
			_id: messageId,
		};

		return this.findOne<T, O>(query, options);
	}

	findOneVisibleByRoomIdAndMessageId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		messageId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			rid,
			_id: messageId,
			_hidden: {
				$ne: true,
			},
		};

		return this.findOne<T, O>(query, options);
	}

	getLastVisibleUserMessageSentByRoomId(rid: string, messageId?: string): Promise<IMessage | null> {
		const query: Filter<IMessage> = {
			rid,
			_hidden: { $ne: true },
			$or: [{ t: 'e2e' }, { t: { $exists: false }, tmid: { $exists: false } }, { t: { $exists: false }, tshow: true }],
			...(messageId && { _id: { $ne: messageId } }),
		};

		const options: FindOptions<IMessage> = {
			sort: {
				ts: -1,
			},
		};

		return this.findOne<IMessage>(query, options);
	}

	async cloneAndSaveAsHistoryByRecord(record: IMessage, user: IMessage['u']): Promise<InsertOneResult<IMessage>> {
		const { _id: _, ...nRecord } = record;
		return this.insertOne({
			...nRecord,
			_hidden: true,
			// @ts-expect-error - mongo allows it, but types don't :(
			parent: record._id,
			editedAt: new Date(),
			editedBy: {
				_id: user._id,
				username: user.username,
			},
		});
	}

	async cloneAndSaveAsHistoryById(_id: string, user: IMessage['u']): Promise<InsertOneResult<IMessage>> {
		const record = await this.findOneById(_id);
		if (!record) {
			throw new Error('Record not found');
		}

		return this.cloneAndSaveAsHistoryByRecord(record, user);
	}

	// UPDATE
	setHiddenById(_id: string, hidden: boolean): Promise<UpdateResult> {
		if (hidden == null) {
			hidden = true;
		}
		const query = { _id };

		const update: UpdateFilter<IMessage> = {
			$set: {
				_hidden: hidden,
			},
		};

		return this.updateOne(query, update);
	}

	setHiddenByIds(ids: string[], hidden: boolean): Promise<Document | UpdateResult> {
		if (hidden == null) {
			hidden = true;
		}
		const query = { _id: { $in: ids } };

		const update: UpdateFilter<IMessage> = {
			$set: {
				_hidden: hidden,
			},
		};

		return this.updateMany(query, update);
	}

	setAsDeletedByIdAndUser(_id: string, user: IMessage['u'], removeEncryptedContent = false): Promise<UpdateResult> {
		const query = { _id };

		const update: UpdateFilter<IMessage> = {
			$set: {
				msg: '',
				t: 'rm',
				urls: [],
				mentions: [],
				attachments: [],
				reactions: {},
				editedAt: new Date(),
				editedBy: {
					_id: user._id,
					username: user.username,
				},
			},
			$unset: {
				'md': 1,
				'blocks': 1,
				'tshow': 1,
				'federation.replacement': 1,
				...(removeEncryptedContent && { content: 1, e2e: 1 }),
			},
		};

		return this.updateOne(query, update);
	}

	setAsDeletedByIdsAndUser(ids: string[], user: IMessage['u']): Promise<Document | UpdateResult> {
		const query = { _id: { $in: ids } };

		const update: UpdateFilter<IMessage> = {
			$set: {
				msg: '',
				t: 'rm',
				urls: [],
				mentions: [],
				attachments: [],
				reactions: {},
				editedAt: new Date(),
				editedBy: {
					_id: user._id,
					username: user.username,
				},
			},
			$unset: {
				'md': 1,
				'blocks': 1,
				'tshow': 1,
				'federation.replacement': 1,
			},
		};

		return this.updateMany(query, update);
	}

	setPinnedByIdAndUserId(
		_id: string,
		pinnedBy: Pick<IUser, '_id' | 'username'> | undefined,
		pinned?: boolean,
		pinnedAt?: Date,
	): Promise<UpdateResult> {
		if (pinned == null) {
			pinned = true;
		}
		if (pinnedAt == null) {
			pinnedAt = undefined;
		}
		const query = { _id };

		const update: UpdateFilter<IMessage> = {
			$set: {
				pinned,
				pinnedAt: pinnedAt || new Date(),
				pinnedBy,
			},
		};

		return this.updateOne(query, update);
	}

	setUrlsById(_id: string, urls: NonNullable<IMessage['urls']>): Promise<UpdateResult> {
		const query = { _id };

		const update: UpdateFilter<IMessage> = {
			$set: {
				urls,
			},
		};

		return this.updateOne(query, update);
	}

	updateAllUsernamesByUserId(userId: string, username: string): Promise<UpdateResult | Document> {
		const query = { 'u._id': userId };

		const update = {
			$set: {
				'u.username': username,
			},
		};

		return this.updateMany(query, update);
	}

	updateUsernameOfEditByUserId(userId: string, username: string): Promise<UpdateResult | Document> {
		const query = { 'editedBy._id': userId };

		const update = {
			$set: {
				'editedBy.username': username,
			},
		};

		return this.updateMany(query, update);
	}

	updateUsernameAndMessageOfMentionByIdAndOldUsername(
		_id: string,
		oldUsername: string,
		newUsername: string,
		newMessage: string,
	): Promise<UpdateResult> {
		const query = {
			_id,
			'mentions.username': oldUsername,
		};

		const update: UpdateFilter<IMessage> = {
			$set: {
				'mentions.$.username': newUsername,
				'msg': newMessage,
			},
			$unset: {
				md: 1,
			},
		};

		return this.updateOne(query, update);
	}

	updateUserStarById(_id: string, userId: string, starred?: boolean): Promise<UpdateResult> {
		let update: UpdateFilter<IMessage>;
		const query = { _id };

		if (starred) {
			update = {
				$addToSet: {
					starred: { _id: userId },
				},
			};
		} else {
			update = {
				$pull: {
					starred: { _id: userId },
				},
			};
		}

		return this.updateOne(query, update);
	}

	setMessageAttachments(_id: string, attachments: IMessage['attachments']): Promise<UpdateResult> {
		const query = { _id };

		const update: UpdateFilter<IMessage> = {
			$set: {
				attachments,
			},
		};

		return this.updateOne(query, update);
	}

	setSlackBotIdAndSlackTs(_id: string, slackBotId: string, slackTs: Date): Promise<UpdateResult> {
		const query = { _id };

		const update: UpdateFilter<IMessage> = {
			$set: {
				slackBotId,
				slackTs,
			},
		};

		return this.updateOne(query, update);
	}

	unlinkUserId(userId: string, newUserId: string, newUsername: string, newNameAlias: string): Promise<UpdateResult | Document> {
		const query = {
			'u._id': userId,
		};

		const update = {
			$set: {
				'alias': newNameAlias,
				'u._id': newUserId,
				'u.username': newUsername,
				'u.name': undefined,
			},
		};

		return this.updateMany(query, update);
	}

	setReceiptsArchivedById(ids: string[], archived: boolean): Promise<UpdateResult | Document> {
		return this.updateMany(
			{
				_id: { $in: ids },
			},
			{
				$set: {
					receiptsArchived: archived,
				},
			},
		);
	}

	// INSERT

	async createWithTypeRoomIdMessageUserAndUnread(
		type: MessageTypesValues,
		rid: string,
		message: string,
		user: Pick<IMessage['u'], '_id' | 'username' | 'name'>,
		unread?: boolean,
		extraData?: Partial<IMessage>,
	): Promise<InsertOneResult<IMessage>> {
		const record: Omit<IMessage, '_id' | '_updatedAt'> = {
			t: type,
			rid,
			ts: new Date(),
			msg: message,
			u: {
				_id: user._id,
				username: user.username,
				name: user.name,
			},
			groupable: false as const,
			...(unread && { unread: true }),
		};

		const data = Object.assign(record, extraData);

		return this.insertOne(data);
	}

	// REMOVE

	removeByRoomIds(rids: string[]): Promise<DeleteResult> {
		return this.deleteMany({ rid: { $in: rids } }, { bulkTrash: true });
	}

	findThreadsByRoomIdPinnedTimestampAndUsers<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		{
			rid,
			pinned,
			ignoreDiscussion = true,
			ts,
			users = [],
		}: { rid: string; pinned: boolean; ignoreDiscussion?: boolean; ts: Filter<IMessage>['ts']; users: string[] },
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IMessage> = {
			rid,
			ts,
			tlm: { $exists: true },
			tcount: { $exists: true },
			...(users.length > 0 && { 'u.username': { $in: users } }),
		};

		if (pinned) {
			query.pinned = { $ne: true };
		}

		if (ignoreDiscussion) {
			query.drid = { $exists: false };
		}

		return this.find<T, O>(query, options);
	}

	async findByIdPinnedTimestampLimitAndUsers(
		rid: string,
		ignorePinned: boolean,
		ignoreDiscussion = true,
		ts: Filter<IMessage>['ts'],
		limit: number,
		users: string[] = [],
		ignoreThreads = true,
		excludeIds: string[] = [],
		includeIds?: string[],
	): Promise<string[]> {
		const query: Filter<IMessage> = {
			rid,
			ts,
			...(users.length > 0 && { 'u.username': { $in: users } }),
			...((includeIds || excludeIds.length) && {
				_id: { ...(includeIds && { $in: includeIds }), ...(excludeIds.length > 0 && { $nin: excludeIds }) },
			}),
		};

		if (ignorePinned) {
			query.pinned = { $ne: true };
		}

		if (ignoreDiscussion) {
			query.drid = { $exists: false };
		}

		if (ignoreThreads) {
			query.tmid = { $exists: false };
			query.tcount = { $exists: false };
		}

		return (
			await this.find(query, {
				projection: {
					_id: 1,
				},
				limit,
			}).toArray()
		).map(({ _id }) => _id);
	}

	async removeByIdPinnedTimestampLimitAndUsers(
		rid: string,
		ignorePinned: boolean,
		ignoreDiscussion = true,
		ts: Filter<IMessage>['ts'],
		limit: number,
		users: string[] = [],
		ignoreThreads = true,
		selectedMessageIds: string[] = [],
	): Promise<{ count: number; deletedIds: string[] }> {
		const query: Filter<IMessage> = {
			rid,
			ts,
			...(users.length > 0 && { 'u.username': { $in: users } }),
		};

		if (ignorePinned) {
			query.pinned = { $ne: true };
		}

		if (ignoreDiscussion) {
			query.drid = { $exists: false };
		}

		if (ignoreThreads) {
			query.tmid = { $exists: false };
			query.tcount = { $exists: false };
		}

		const notCountedMessages = await this.countDocuments({
			...query,
			...(limit && { _id: { $in: selectedMessageIds } }),
			$or: [{ _hidden: true }, { editedAt: { $exists: true }, editedBy: { $exists: true }, t: 'rm' }],
		});

		const deletedIds: string[] = [];
		const onTrash = ({ _id }: IMessage) => deletedIds.push(_id);

		if (!limit) {
			const count = (await this.deleteMany(query, { onTrash })).deletedCount - notCountedMessages;

			return { count, deletedIds };
		}

		const count =
			(
				await this.deleteMany(
					{
						...query,
						_id: {
							$in: selectedMessageIds,
						},
					},
					{ bulkTrash: true, onTrash },
				)
			).deletedCount - notCountedMessages;

		return { count, deletedIds };
	}

	removeByUserId(userId: string): Promise<DeleteResult> {
		const query = { 'u._id': userId };

		return this.deleteMany(query);
	}

	getMessageByFileId(fileID: string): Promise<IMessage | null> {
		return this.findOne({
			$or: [{ 'file._id': fileID }, { 'files._id': fileID }],
		});
	}

	getMessageByFileIdAndUsername(fileID: string, userId: string): Promise<IMessage | null> {
		const query = {
			'file._id': fileID,
			'u._id': userId,
		};

		const options = {
			projection: {
				unread: 0,
				mentions: 0,
				channels: 0,
				groupable: 0,
			},
		};

		return this.findOne(query, options);
	}

	setVisibleMessagesAsRead(rid: string, until: Date): Promise<UpdateResult | Document> {
		return this.updateMany(
			{
				rid,
				unread: true,
				ts: { $lt: until },
				$or: [
					{
						tmid: { $exists: false },
					},
					{
						tshow: true,
					},
				],
			},
			{
				$unset: {
					unread: 1,
				},
			},
		);
	}

	setThreadMessagesAsRead(rid: string, tmid: string, until: Date): Promise<UpdateResult | Document> {
		return this.updateMany(
			{
				rid,
				unread: true,
				ts: { $lt: until },
				tmid,
			},
			{
				$unset: {
					unread: 1,
				},
			},
		);
	}

	setAsReadById(_id: string): Promise<UpdateResult> {
		return this.updateOne(
			{
				_id,
			},
			{
				$unset: {
					unread: 1,
				},
			},
		);
	}

	findVisibleUnreadMessagesByRoomAndDate(rid: string, after: Date): FindCursor<Pick<IMessage, '_id' | 't' | 'pinned' | 'drid' | 'tmid'>> {
		const query = {
			rid,
			unread: true,
			$or: [
				{
					tmid: { $exists: false },
				},
				{
					tshow: true,
				},
			],
			...(after && { ts: { $gt: after } }),
		};

		return this.find(query, {
			projection: {
				_id: 1,
				t: 1,
				pinned: 1,
				drid: 1,
				tmid: 1,
			},
		});
	}

	findUnreadThreadMessagesByDate(
		rid: string,
		tmid: string,
		userId: string,
		after: Date,
	): FindCursor<Pick<IMessage, '_id' | 't' | 'pinned' | 'drid' | 'tmid'>> {
		const query = {
			rid,
			'unread': true,
			'u._id': { $ne: userId },
			tmid,
			'tshow': { $exists: false },
			...(after && { ts: { $gt: after } }),
		};

		return this.find(query, {
			projection: {
				_id: 1,
				t: 1,
				pinned: 1,
				drid: 1,
				tmid: 1,
			},
		});
	}

	/**
	 * Copy metadata from the discussion to the message in the parent channel which links to it.
	 * The metadata is received from the caller, so the update is guarded to not overwrite the
	 * parent message with an older state of the discussion room.
	 */
	async refreshDiscussionMetadata(room: Pick<IRoom, '_id' | 'msgs' | 'lm'>): Promise<null | WithId<IMessage>> {
		const { _id: drid, msgs: dcount, lm: dlm } = room;

		const query = {
			drid,
			$or: [{ dlm: { $exists: false } }, ...(dlm ? [{ dlm: { $lte: dlm } }] : [])],
		};

		return this.findOneAndUpdate(
			query,
			{
				$set: {
					dcount,
					...(dlm && { dlm }),
				},
			},
			{ returnDocument: 'after' },
		);
	}

	async incDiscussionMetadata(room: Pick<IRoom, '_id' | 'lm'>, dcountInc: number): Promise<null | WithId<IMessage>> {
		const { _id: drid, lm: dlm } = room;

		return this.findOneAndUpdate(
			{ drid },
			[
				{
					$set: {
						dcount: { $max: [0, { $add: [{ $ifNull: ['$dcount', 0] }, dcountInc] }] },
						...(dlm && { dlm: { $max: ['$dlm', dlm] } }),
					},
				},
			],
			{ returnDocument: 'after' },
		);
	}

	// //////////////////////////////////////////////////////////////////
	// threads

	countThreads(): Promise<number> {
		return this.countDocuments({ tcount: { $exists: true } });
	}

	updateRepliesByThreadId(tmid: string, replies: string[], ts: Date | undefined): Promise<UpdateResult> {
		return this.updateOne(
			{ _id: tmid },
			{
				$addToSet: { replies: { $each: replies } },
				...(ts && { $set: { tlm: ts }, $inc: { tcount: 1 } }),
			},
		);
	}

	async getThreadFollowsByThreadId(tmid: string): Promise<string[] | undefined> {
		const msg = await this.findOneById(tmid, { projection: { replies: 1 } });
		return msg?.replies;
	}

	addThreadFollowerByThreadId(tmid: string, userId: string): Promise<UpdateResult> {
		const query = {
			_id: tmid,
		};

		const update: UpdateFilter<IMessage> = {
			$addToSet: {
				replies: userId,
			},
		};

		return this.updateOne(query, update);
	}

	removeThreadFollowerByThreadId(tmid: string, userId: string): Promise<UpdateResult> {
		const query = {
			_id: tmid,
		};

		const update: UpdateFilter<IMessage> = {
			$pull: {
				replies: userId,
			},
		};

		return this.updateOne(query, update);
	}

	findThreadsByRoomId(rid: string, skip: number, limit: number): FindCursor<IMessage> {
		return this.find({ rid, tcount: { $exists: true } }, { sort: { tlm: -1 }, skip, limit });
	}

	findAgentLastMessageByVisitorLastMessageTs(roomId: string, visitorLastMessageTs: Date): Promise<IMessage | null> {
		const query = {
			rid: roomId,
			ts: { $gt: visitorLastMessageTs },
			token: { $exists: false },
		};

		return this.findOne(query, { sort: { ts: 1 } });
	}

	findAllImportedMessagesWithFilesToDownload(): FindCursor<IMessageWithPendingFileImport> {
		const query = {
			'_importFile.downloadUrl': {
				$exists: true,
			},
			'_importFile.rocketChatUrl': {
				$exists: false,
			},
			'_importFile.downloaded': {
				$ne: true,
			},
			'_importFile.external': {
				$ne: true,
			},
		};

		return this.find<IMessageWithPendingFileImport>(query);
	}

	countAllImportedMessagesWithFilesToDownload(): Promise<number> {
		const query = {
			'_importFile.downloadUrl': {
				$exists: true,
			},
			'_importFile.rocketChatUrl': {
				$exists: false,
			},
			'_importFile.downloaded': {
				$ne: true,
			},
			'_importFile.external': {
				$ne: true,
			},
		};

		return this.countDocuments(query);
	}

	decreaseReplyCountById(_id: string, inc = -1): Promise<IMessage | null> {
		const query = { _id };
		const update: UpdateFilter<IMessage> = {
			$inc: {
				tcount: inc,
			},
		};
		return this.findOneAndUpdate(query, update, { returnDocument: 'after' });
	}

	removeFileAttachmentsByMessageIds(_ids: string[], replaceWith?: MessageAttachment) {
		if (!_ids || _ids.length === 0) {
			return Promise.resolve({ acknowledged: true, modifiedCount: 0, upsertedId: null, upsertedCount: 0, matchedCount: 0 });
		}
		const setAttachments = replaceWith
			? {
					$map: {
						input: '$attachments',
						as: 'att',
						in: {
							$cond: [{ $eq: ['$$att.type', 'file'] }, replaceWith, '$$att'],
						},
					},
				}
			: {
					$filter: {
						input: '$attachments',
						as: 'att',
						cond: { $ne: ['$$att.type', 'file'] },
					},
				};

		return this.updateMany({ _id: { $in: _ids } }, [
			{
				$set: {
					attachments: setAttachments,
				},
			},
		]);
	}

	findByDiscussionIdsOrQuotingInRoomIds<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(drids: IRoom['_id'][], messageLinkPattern: string, options?: O): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{ $or: [{ drid: { $in: drids } }, { 'rid': { $in: drids }, 'attachments.message_link': { $regex: messageLinkPattern } }] },
			options,
		);
	}

	replaceQuotedFileAttachmentsByMessageIds(_ids: string[], messageLinkPattern: string, replaceWith: MessageAttachment) {
		return this.updateMany({ _id: { $in: _ids } }, [
			{
				$set: {
					attachments: {
						$map: {
							input: '$attachments',
							as: 'att',
							in: {
								$cond: [
									{
										$and: [
											{ $isArray: '$$att.attachments' },
											{ $regexMatch: { input: { $ifNull: ['$$att.message_link', ''] }, regex: messageLinkPattern } },
										],
									},
									{
										$mergeObjects: [
											'$$att',
											{
												attachments: {
													$map: {
														input: '$$att.attachments',
														as: 'nested',
														in: { $cond: [{ $eq: ['$$nested.type', 'file'] }, replaceWith, '$$nested'] },
													},
												},
											},
										],
									},
									'$$att',
								],
							},
						},
					},
				},
			},
		]);
	}

	clearFilesByMessageIds(_ids: string[]) {
		if (!_ids || _ids.length === 0) {
			return Promise.resolve({ acknowledged: true, modifiedCount: 0, upsertedId: null, upsertedCount: 0, matchedCount: 0 });
		}
		return this.updateMany(
			{ _id: { $in: _ids } },
			{
				$set: { files: [] },
				$unset: { file: 1 },
			},
		);
	}
}
