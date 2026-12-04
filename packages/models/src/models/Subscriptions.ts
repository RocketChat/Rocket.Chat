import type { AtLeast, IRole, IRoom, ISubscription, IUser, RocketChatRecordDeleted, SpotlightUser } from '@rocket.chat/core-typings';
import type {
	SubscriptionAggregation,
	ISubscriptionsModel,
	DocumentWithProjection,
	FindOptionsWithProjection,
} from '@rocket.chat/model-typings';
import { escapeRegExp } from '@rocket.chat/tools';
import { compact } from 'lodash';
import type {
	FindCursor,
	Db,
	Filter,
	FindOptions,
	UpdateResult,
	DeleteResult,
	Document,
	AggregateOptions,
	IndexDescription,
	UpdateFilter,
	InsertOneResult,
	InsertManyResult,
	AggregationCursor,
	CountDocumentsOptions,
	DeleteOptions,
	WithId,
	ClientSession,
} from 'mongodb';

import { Rooms, Users } from '../proxies';
import { BaseRaw, type TrashStore } from './BaseRaw';

export class SubscriptionsRaw extends BaseRaw<ISubscription> implements ISubscriptionsModel {
	constructor(db: Db, trash?: TrashStore<RocketChatRecordDeleted<ISubscription>>) {
		super(db, 'subscription', trash);
	}

	protected override modelIndexes(): IndexDescription[] {
		// Add all indexes from constructor to here
		return [
			{ key: { E2EKey: 1 }, unique: true, sparse: true },
			{ key: { 'rid': 1, 'u._id': 1 }, unique: true },
			{ key: { 'rid': 1, 'u._id': 1, 'open': 1 } },
			{ key: { 'rid': 1, 'u.username': 1 } },
			{ key: { 'rid': 1, 'alert': 1, 'u._id': 1 } },
			{ key: { rid: 1, roles: 1 } },
			{ key: { 'u._id': 1, 'name': 1, 't': 1 } },
			{ key: { name: 1, t: 1 } },
			{ key: { open: 1 } },
			{ key: { alert: 1 } },
			{ key: { ts: 1 } },
			{ key: { ls: 1 } },
			{ key: { autoTranslate: 1 }, sparse: true },
			{ key: { autoTranslateLanguage: 1 }, sparse: true },
			{ key: { 'userHighlights.0': 1 }, sparse: true },
			{ key: { prid: 1 } },
			{ key: { 'u._id': 1, 'open': 1, 'department': 1 } },
			{ key: { rid: 1, ls: 1 } },
			{ key: { 'u._id': 1, 'autotranslate': 1 } },
			{ key: { 'v._id': 1, 'open': 1 } },
		];
	}

	findNotificationRecipients(query: Filter<ISubscription>): Promise<SubscriptionAggregation[]> {
		return this.aggregate<SubscriptionAggregation>([
			{ $match: query },
			{
				$lookup: {
					from: 'users',
					localField: 'u._id',
					foreignField: '_id',
					as: 'receiver',
				},
			},
			{
				$match: {
					'receiver.active': true,
				},
			},
			{
				$project: {
					'desktopNotifications': 1,
					'emailNotifications': 1,
					'mobilePushNotifications': 1,
					'muteGroupMentions': 1,
					'name': 1,
					'rid': 1,
					'userHighlights': 1,
					'u._id': 1,
					'receiver.active': 1,
					'receiver.emails': 1,
					'receiver.language': 1,
					'receiver.status': 1,
					'receiver.statusConnection': 1,
					'receiver.username': 1,
					'receiver.settings.preferences.enableMobileRinging': 1,
					'audioNotificationValue': 1,
				},
			},
		]).toArray();
	}

	async getBadgeCount(uid: string): Promise<number> {
		const [result] = await this.aggregate<{ total: number }>([
			{ $match: { 'u._id': uid, 'archived': { $ne: true } } },
			{
				$group: {
					_id: 'total',
					total: { $sum: '$unread' },
				},
			},
		]).toArray();

		return result?.total || 0;
	}

	findOneByRoomIdAndUserId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		uid: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			rid,
			'u._id': uid,
		};

		return this.findOne<T, O>(query, options);
	}

	findByUserIdAndRoomIds<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		roomIds: Array<string>,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'u._id': userId,
			'rid': {
				$in: roomIds,
			},
		};

		return this.find<T, O>(query, options);
	}

	findByRoomId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			rid: roomId,
		};

		return this.find<T, O>(query, options);
	}

	findUnarchivedByRoomId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'rid': roomId,
			'archived': { $ne: true },
			'u._id': { $exists: true },
		};

		return this.find<T, O>(query, options);
	}

	findByRoomIdAndNotUserId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		userId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'rid': roomId,
			'u._id': {
				$ne: userId,
			},
		};

		return this.find<T, O>(query, options);
	}

	countByRoomIdAndUserId(rid: string, uid: string | undefined, includeInvitations = false): Promise<number> {
		const query = {
			rid,
			'u._id': uid,
			...(includeInvitations ? { $or: [{ status: { $exists: false } }, { status: 'INVITED' as const }] } : { status: { $exists: false } }),
		};

		return this.countDocuments(query);
	}

	countUnarchivedByRoomId(rid: string): Promise<number> {
		const query = {
			rid,
			'archived': { $ne: true },
			'u._id': { $exists: true },
		};
		return this.countDocuments(query);
	}

	countUnarchivedByRoomIdAndNotUserId(rid: string, uid: string): Promise<number> {
		const query = {
			rid,
			'archived': { $ne: true },
			'u._id': {
				$ne: uid,
			},
		};
		return this.countDocuments(query);
	}

	async isUserInRole(uid: IUser['_id'], roleId: IRole['_id'], rid?: IRoom['_id']): Promise<boolean> {
		if (rid == null) {
			return false;
		}

		const query = {
			'u._id': uid,
			rid,
			'roles': roleId,
		};

		return !!(await this.findOne(query, { projection: { _id: 1 } }));
	}

	setAsReadByRoomIdAndUserId(
		rid: string,
		uid: string,
		readThreads = false,
		alert = false,
		options: FindOptions<ISubscription> = {},
	): ReturnType<BaseRaw<ISubscription>['updateOne']> {
		const query: Filter<ISubscription> = {
			rid,
			'u._id': uid,
		};

		const update = {
			...(readThreads && {
				$unset: {
					tunread: 1,
					tunreadUser: 1,
					tunreadGroup: 1,
				} as const,
			}),
			$set: {
				open: true,
				alert,
				unread: 0,
				userMentions: 0,
				groupMentions: 0,
				ls: new Date(),
			},
		};

		return this.updateOne(query, update, options);
	}

	removeRolesByUserId(uid: IUser['_id'], roles: IRole['_id'][], rid: IRoom['_id']): Promise<UpdateResult> {
		const query = {
			'u._id': uid,
			rid,
		};

		const update = {
			$pullAll: {
				roles,
			},
		};

		return this.updateOne(query, update);
	}

	async findUsersInRoles<P extends Document = IUser, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		roles: IRole['_id'][],
		rid: IRoom['_id'] | undefined,
		options?: O,
	): Promise<FindCursor<DocumentWithProjection<P, O>>> {
		const query = {
			roles: { $in: roles },
			...(rid && { rid }),
		};

		// this projection is internal to the lookup below, so it must not be typed against the caller's `O`
		const subscriptions = await this.find(query, { projection: { 'u._id': 1 } }).toArray();

		const users = compact(subscriptions.map((subscription) => subscription.u?._id).filter(Boolean));

		// TODO remove dependency to other models - this logic should be inside a function/service
		return Users.find<P, O>({ _id: { $in: users } }, options);
	}

	async countUsersInRoles(roles: IRole['_id'][], rid: IRoom['_id'] | undefined): Promise<number> {
		const query = {
			roles: { $in: roles },
			...(rid && { rid }),
		};

		// Ideally, the count of subscriptions would be the same (or really similar) to the count in users
		// As sub/user/room is a 1:1 relation.
		return this.countDocuments(query);
	}

	addRolesByUserId(uid: IUser['_id'], roles: IRole['_id'][], rid?: IRoom['_id']): Promise<UpdateResult> {
		if (!Array.isArray(roles)) {
			roles = [roles];
			if (process.env.NODE_ENV === 'development') {
				console.warn('[WARN] Subscriptions.addRolesByUserId: roles should be an array');
			}
		}

		const query = {
			'u._id': uid,
			rid,
		};

		const update = {
			$addToSet: {
				roles: { $each: roles },
			},
		};

		return this.updateOne(query, update);
	}

	async isUserInRoleScope(uid: IUser['_id'], rid?: IRoom['_id']): Promise<boolean> {
		const query = {
			'u._id': uid,
			rid,
		};

		if (!rid) {
			return false;
		}
		const options = {
			projection: { _id: 1 },
		};

		const found = await this.findOne(query, options);
		return !!found;
	}

	findByRolesAndRoomId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		{ roles, rid }: { roles: string; rid?: string },
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				roles,
				...(rid && { rid }),
			},
			options,
		);
	}

	findByUserIdAndTypes<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		types: ISubscription['t'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'u._id': userId,
			't': {
				$in: types,
			},
		};

		return this.find<T, O>(query, options);
	}

	findOpenByVisitorIds<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		visitorIds: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'open': true,
			'v._id': { $in: visitorIds },
		};

		return this.find<T, O>(query, options);
	}

	findByRoomIdAndNotAlertOrOpenExcludingUserIds<
		T extends Document = ISubscription,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		{
			roomId,
			uidsExclude,
			uidsInclude,
			onlyRead,
		}: {
			roomId: ISubscription['rid'];
			uidsExclude?: ISubscription['u']['_id'][];
			uidsInclude?: ISubscription['u']['_id'][];
			onlyRead: boolean;
		},
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			rid: roomId,
			...(uidsExclude?.length && {
				'u._id': { $nin: uidsExclude },
			}),
			...(onlyRead && {
				$or: [...(uidsInclude?.length ? [{ 'u._id': { $in: uidsInclude } }] : []), { alert: { $ne: true } }, { open: { $ne: true } }],
			}),
		};

		return this.find<T, O>(query, options);
	}

	async removeByRoomId(
		roomId: ISubscription['rid'],
		options?: DeleteOptions & { onTrash: (doc: ISubscription) => void },
	): Promise<DeleteResult> {
		const query = {
			rid: roomId,
		};

		const deleteResult = await this.deleteMany(query, options);

		if (deleteResult?.deletedCount) {
			await Rooms.incUsersCountByIds([roomId], -deleteResult.deletedCount, { session: options?.session });
		}

		await Users.removeRoomByRoomId(roomId, { session: options?.session });

		return deleteResult;
	}

	async findConnectedUsersExcept(
		userId: string,
		searchTerm: string,
		exceptions: string[],
		searchFields: string[],
		extraConditions: Filter<IUser>,
		limit: number,
		roomType?: ISubscription['t'],
		{ startsWith = false, endsWith = false }: { startsWith?: string | false; endsWith?: string | false } = {},
		options: AggregateOptions = {},
	): Promise<SpotlightUser[]> {
		const termRegex = new RegExp((startsWith ? '^' : '') + escapeRegExp(searchTerm) + (endsWith ? '$' : ''), 'i');
		const orStatement = searchFields.reduce(
			(acc, el) => {
				acc.push({ [el.trim()]: termRegex });
				return acc;
			},
			[] as { [x: string]: RegExp }[],
		);

		return this.aggregate<SpotlightUser>(
			[
				// Match all subscriptions of the requester
				{
					$match: {
						'u._id': userId,
						...(roomType ? { t: roomType } : {}),
					},
				},
				// Group by room id and drop all other subcription data
				{
					$group: {
						_id: '$rid',
					},
				},
				// find all subscriptions to the same rooms by other users
				{
					$lookup: {
						from: 'rocketchat_subscription',
						as: 'subscription',
						let: {
							rid: '$_id',
						},
						// Only `u._id` is read downstream (next $group); projecting it away keeps the
						// $unwind/$group volume tiny instead of carrying full subscription documents.
						pipeline: [
							{ $match: { '$expr': { $eq: ['$rid', '$$rid'] }, 'u._id': { $ne: userId } } },
							{ $project: { '_id': 0, 'u._id': 1 } },
						],
					},
				},
				// Unwind the subscription so we have a separate document for each
				{
					$unwind: {
						path: '$subscription',
					},
				},
				// Group the data by user id, keeping track of how many documents each user had
				{
					$group: {
						_id: '$subscription.u._id',
						score: {
							$sum: 1,
						},
					},
				},
				// Load the data for the subscription's user, ignoring those who don't match the search terms
				{
					$lookup: {
						from: 'users',
						as: 'user',
						let: { id: '$_id' },
						pipeline: [
							{
								$match: {
									$expr: { $eq: ['$_id', '$$id'] },
									...extraConditions,
									active: true,
									username: {
										$exists: true,
										...(exceptions.length > 0 && { $nin: exceptions }),
									},
									...(searchTerm && orStatement.length > 0 && { $or: orStatement }),
								},
							},
							// Only these fields are read by the final $group; avoid hauling full user documents.
							{ $project: { name: 1, username: 1, nickname: 1, status: 1, statusText: 1, avatarETag: 1 } },
						],
					},
				},
				// Discard documents that didn't load any user data in the previous step:
				{
					$unwind: {
						path: '$user',
					},
				},
				// Use group to organize the data at the same time that we pick what to project to the end result
				{
					$group: {
						_id: '$_id',
						score: {
							$sum: '$score',
						},
						name: { $first: '$user.name' },
						username: { $first: '$user.username' },
						nickname: { $first: '$user.nickname' },
						status: { $first: '$user.status' },
						statusText: { $first: '$user.statusText' },
						avatarETag: { $first: '$user.avatarETag' },
					},
				},
				// Sort by score
				{
					$sort: {
						score: -1,
					},
				},
				// Limit the number of results
				{
					$limit: limit,
				},
			],
			options,
		).toArray();
	}

	incUnreadForRoomIdExcludingUserIds(
		roomId: IRoom['_id'],
		userIds: IUser['_id'][],
		inc: number,
		senderId: IUser['_id'],
	): Promise<UpdateResult | Document> {
		if (inc == null) {
			inc = 1;
		}
		const query = {
			'rid': roomId,
			'u._id': {
				$nin: userIds,
			},
			'ignored': { $ne: senderId },
		};

		const update = {
			$set: {
				alert: true,
				open: true,
			},
			$inc: {
				unread: inc,
			},
		};

		return this.updateMany(query, update);
	}

	setAlertForRoomIdExcludingUserId(roomId: IRoom['_id'], senderId: IUser['_id']): Promise<UpdateResult | Document> {
		const query = {
			'rid': roomId,
			'u._id': {
				$ne: senderId,
			},
			'ignored': { $ne: senderId },
			'alert': { $ne: true },
		};

		const update = {
			$set: {
				alert: true,
			},
		};
		return this.updateMany(query, update);
	}

	setOpenForRoomIdExcludingUserId(roomId: IRoom['_id'], userId: IUser['_id']): Promise<UpdateResult | Document> {
		const query = {
			'rid': roomId,
			'u._id': {
				$ne: userId,
			},
			'open': { $ne: true },
		};

		const update = {
			$set: {
				open: true,
			},
		};
		return this.updateMany(query, update);
	}

	updateNameAndFnameByVisitorIds(visitorIds: string[], name: string): Promise<UpdateResult | Document> {
		const query = { 'v._id': { $in: visitorIds } };

		const update = {
			$set: {
				name,
				fname: name,
			},
		};

		return this.updateMany(query, update);
	}

	async setGroupE2EKeyAndOldRoomKeys(_id: string, key: string, oldRoomKeys?: ISubscription['oldRoomKeys']): Promise<UpdateResult> {
		const query = { _id };
		const update = { $set: { E2EKey: key, ...(oldRoomKeys && { oldRoomKeys }) } };
		return this.updateOne(query, update);
	}

	async setGroupE2EKey(_id: string, key: string): Promise<UpdateResult> {
		const query = { _id };
		const update = { $set: { E2EKey: key } };
		return this.updateOne(query, update);
	}

	setGroupE2ESuggestedKey(uid: string, rid: string, key: string): Promise<null | WithId<ISubscription>> {
		const query = { rid, 'u._id': uid };
		const update = { $set: { E2ESuggestedKey: key } };
		return this.findOneAndUpdate(query, update, { returnDocument: 'after' });
	}

	setE2EKeyByUserIdAndRoomId(userId: string, rid: string, key: string): Promise<null | WithId<ISubscription>> {
		const query = { rid, 'u._id': userId };
		const update = { $set: { E2EKey: key } };

		return this.findOneAndUpdate(query, update, { returnDocument: 'after' });
	}

	setGroupE2ESuggestedKeyAndOldRoomKeys(
		uid: string,
		rid: string,
		key: string,
		suggestedOldRoomKeys?: ISubscription['suggestedOldRoomKeys'],
	): Promise<null | WithId<ISubscription>> {
		const query = { rid, 'u._id': uid };
		const update = { $set: { E2ESuggestedKey: key, ...(suggestedOldRoomKeys && { suggestedOldRoomKeys }) } };
		return this.findOneAndUpdate(query, update, { returnDocument: 'after' });
	}

	unsetGroupE2ESuggestedKeyAndOldRoomKeys(_id: string): Promise<UpdateResult | Document> {
		const query = { _id };
		return this.updateOne(query, { $unset: { E2ESuggestedKey: 1, suggestedOldRoomKeys: 1 } });
	}

	setOnHoldByRoomId(rid: string): Promise<UpdateResult> {
		return this.updateOne({ rid }, { $set: { onHold: true } });
	}

	unsetOnHoldByRoomId(rid: string): Promise<UpdateResult> {
		return this.updateOne({ rid }, { $unset: { onHold: 1 } });
	}

	updateAutoTranslateById(_id: string, autoTranslate: boolean): Promise<UpdateResult> {
		const query = {
			_id,
		};

		let update: UpdateFilter<ISubscription>;
		if (autoTranslate) {
			update = {
				$set: {
					autoTranslate,
				},
			};
		} else {
			update = {
				$set: {
					autoTranslate: false,
				},
			};
		}

		return this.updateOne(query, update);
	}

	updateDraftByRoomIdAndUserId(rid: string, uid: string, draft: string | undefined, tmid?: string): Promise<null | WithId<ISubscription>> {
		const query = { rid, 'u._id': uid };

		const field = tmid ? `threadDrafts.${tmid}` : 'draft';
		const update = draft ? { $set: { [field]: draft } } : { $unset: { [field]: 1 as const } };

		return this.findOneAndUpdate(query, update, { returnDocument: 'after' });
	}

	setAutoTranslateByUserId(userId: IUser['_id'], language: string | null): Promise<UpdateResult | Document> {
		if (language) {
			return Promise.all([
				this.updateMany({ 'u._id': userId, 'autoTranslate': true }, { $set: { autoTranslateLanguage: language } }),
				this.updateMany(
					{ 'u._id': userId, 'autoTranslate': { $exists: false } },
					{ $set: { autoTranslate: true, autoTranslateLanguage: language } },
				),
			]).then(([updateResult, enableResult]) => ({
				...updateResult,
				modifiedCount: updateResult.modifiedCount + enableResult.modifiedCount,
			}));
		}

		return this.updateMany({ 'u._id': userId, 'autoTranslate': true }, { $unset: { autoTranslate: 1, autoTranslateLanguage: 1 } });
	}

	findByAutoTranslateAndUserId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: ISubscription['u']['_id'],
		autoTranslate: ISubscription['autoTranslate'] = true,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'u._id': userId,
			autoTranslate,
		};

		return this.find<T, O>(query, options);
	}

	disableAutoTranslateByRoomId(roomId: IRoom['_id']): Promise<UpdateResult | Document> {
		const query = {
			rid: roomId,
		};

		return this.updateMany(query, { $unset: { autoTranslate: 1 } });
	}

	updateAutoTranslateLanguageById(_id: string, autoTranslateLanguage: string): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				autoTranslateLanguage,
			},
		};

		return this.updateOne(query, update);
	}

	getAutoTranslateLanguagesByRoomAndNotUser(rid: string, userId: string): Promise<(string | undefined)[]> {
		const query = {
			rid,
			'u._id': { $ne: userId },
			'autoTranslate': true,
		};
		return this.distinct('autoTranslateLanguage', query);
	}

	findByRidWithoutE2EKey<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			rid,
			E2EKey: {
				$exists: false,
			},
		};

		return this.find<T, O>(query, options);
	}

	findUsersWithPublicE2EKeyByRids(
		rids: IRoom['_id'][],
		excludeUserId: IUser['_id'],
		usersLimit = 50,
	): AggregationCursor<{ rid: IRoom['_id']; users: { _id: IUser['_id']; public_key: string }[] }> {
		return this.aggregate([
			{
				$match: {
					'rid': {
						$in: rids,
					},
					'E2EKey': {
						$exists: false,
					},
					'E2ESuggestedKey': { $exists: false },
					'u._id': {
						$ne: excludeUserId,
					},
				},
			},
			{
				$lookup: {
					from: 'users',
					localField: 'u._id',
					foreignField: '_id',
					as: 'user',
				},
			},
			{
				$unwind: '$user',
			},
			{
				$match: {
					'user.e2e.public_key': {
						$exists: 1,
					},
				},
			},
			{
				$group: {
					_id: {
						rid: '$rid',
					},
					users: { $push: { _id: '$user._id', public_key: '$user.e2e.public_key' } },
				},
			},
			{
				$project: {
					rid: '$_id.rid',
					users: { $slice: ['$users', usersLimit] },
					_id: 0,
				},
			},
		]);
	}

	updateAudioNotificationValueById(_id: string, audioNotificationValue: string): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				audioNotificationValue,
			},
		};

		return this.updateOne(query, update);
	}

	clearAudioNotificationValueById(_id: string): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {
			$unset: {
				audioNotificationValue: 1,
			},
		};

		return this.updateOne(query, update);
	}

	updateNotificationsPrefById(
		_id: string,
		notificationPref: { value: number; origin: string } | null,
		notificationField: keyof ISubscription,
		notificationPrefOrigin: keyof ISubscription,
	): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {};

		if (notificationPref === null) {
			update.$unset = {
				[notificationField]: 1,
				[notificationPrefOrigin]: 1,
			};
		} else {
			update.$set = {
				[notificationField]: notificationPref.value,
				[notificationPrefOrigin]: notificationPref.origin,
			};
		}

		return this.updateOne(query, update);
	}

	updateUnreadAlertById(_id: string, unreadAlert: ISubscription['unreadAlert']): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				unreadAlert,
			},
		};

		return this.updateOne(query, update);
	}

	updateDisableNotificationsById(_id: string, disableNotifications: boolean): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				disableNotifications,
			},
		};

		return this.updateOne(query, update);
	}

	updateHideUnreadStatusById(_id: string, hideUnreadStatus: boolean): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {
			...(hideUnreadStatus === true ? { $set: { hideUnreadStatus } } : { $unset: { hideUnreadStatus: 1 } }),
		};

		return this.updateOne(query, update);
	}

	updateHideMentionStatusById(_id: string, hideMentionStatus: boolean): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> =
			hideMentionStatus === true
				? {
						$set: {
							hideMentionStatus,
						},
					}
				: {
						$unset: {
							hideMentionStatus: 1,
						},
					};

		return this.updateOne(query, update);
	}

	updateMuteGroupMentions(_id: string, muteGroupMentions: boolean): Promise<UpdateResult> {
		const query = {
			_id,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				muteGroupMentions,
			},
		};

		return this.updateOne(query, update);
	}

	changeDepartmentByRoomId(rid: string, department: string): Promise<UpdateResult> {
		const query = {
			rid,
		};
		const update: UpdateFilter<ISubscription> = {
			$set: {
				department,
			},
		};

		return this.updateOne(query, update);
	}

	resetUserE2EKey(userId: string): Promise<UpdateResult | Document> {
		return this.updateMany(
			{ 'u._id': userId },
			{
				$unset: {
					E2EKey: '',
					E2ESuggestedKey: 1,
					oldRoomKeys: 1,
				},
			},
		);
	}

	findByUserIdWithoutE2E<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'u._id': userId,
			'E2EKey': {
				$exists: false,
			},
		};

		return this.find<T, O>(query, options);
	}

	findOneByRoomIdAndUsername<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		username: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			'rid': roomId,
			'u.username': username,
		};

		return this.findOne<T, O>(query, options);
	}

	// FIND
	findByUserId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<ISubscription> = { 'u._id': userId, 'status': { $ne: 'BANNED' as const } };

		return this.find<T, O>(query, options);
	}

	findByUserIdExceptType<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		typeException: ISubscription['t'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
			't': { $ne: typeException },
		};

		return this.find<T, O>(query, options);
	}

	findByUserIdAndType<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		type: ISubscription['t'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
			't': type,
		};

		return this.find<T, O>(query, options);
	}

	/**
	 * @param {IUser['_id']} userId
	 * @param {IRole['_id'][]} roles
	 * @param {any} options
	 */
	findByUserIdAndRoles<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		roles: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'u._id': userId,
			'roles': { $in: roles },
		};

		return this.find<T, O>(query, options);
	}

	/**
	 * @param {string} roomId
	 * @param {IRole['_id'][]} roles the list of roles
	 */
	findByRoomIdAndRoles<P extends Document = ISubscription, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		roomId: string,
		roles: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<P, O>> {
		const query = {
			rid: roomId,
			roles: { $in: ([] as string[]).concat(roles) },
		};

		return this.find<P, O>(query, options);
	}

	countByRoomIdAndRoles(roomId: string, roles: string[]): Promise<number> {
		roles = ([] as string[]).concat(roles);
		const query = {
			rid: roomId,
			roles: { $in: roles },
		};

		return this.countDocuments(query);
	}

	countByUserIdExceptType(userId: string, typeException: ISubscription['t']): Promise<number> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
			't': { $ne: typeException },
		};

		return this.countDocuments(query);
	}

	countByRoomId(roomId: string, options?: CountDocumentsOptions): Promise<number> {
		const query = {
			rid: roomId,
		};

		if (options) {
			return this.countDocuments(query, options);
		}

		return this.countDocuments(query);
	}

	findByType<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		types: ISubscription['t'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<ISubscription> = {
			t: {
				$in: types,
			},
		};

		return this.find<T, O>(query, options);
	}

	findByTypeAndUserId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		type: ISubscription['t'],
		userId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<ISubscription> = {
			't': type,
			'u._id': userId,
		};

		return this.find<T, O>(query, options);
	}

	findByRoomWithUserHighlights<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'rid': roomId,
			'userHighlights.0': { $exists: true },
		};

		return this.find<T, O>(query, options);
	}

	async getLastSeen(options: FindOptions<ISubscription> = { projection: { _id: 0, ls: 1 } }): Promise<Date | undefined> {
		options.sort = { ls: -1 };
		options.limit = 1;
		const [subscription] = await this.find({}, options).toArray();
		return subscription?.ls;
	}

	findByRoomIdAndUserIds<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: ISubscription['rid'],
		userIds: ISubscription['u']['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'rid': roomId,
			'u._id': {
				$in: userIds,
			},
		};

		return this.find<T, O>(query, options);
	}

	findByRoomIdWhenUserIdExists<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = { rid, 'u._id': { $exists: true } };

		return this.find<T, O>(query, options);
	}

	findByRoomIdWhenUsernameExists<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = { rid, 'u.username': { $exists: true } };

		return this.find<T, O>(query, options);
	}

	countByRoomIdWhenUsernameExists(rid: string): Promise<number> {
		const query = { rid, 'u.username': { $exists: true } };

		return this.countDocuments(query);
	}

	getMinimumLastSeenByRoomId(rid: string): Promise<Pick<ISubscription, '_id' | 'ls'> | null> {
		return this.findOne(
			{
				rid,
				archived: { $ne: true },
			},
			{
				sort: {
					ls: 1,
				},
				projection: {
					ls: 1,
				},
			},
		);
	}

	// UPDATE
	archiveByRoomId(roomId: string): Promise<UpdateResult | Document> {
		const query = { rid: roomId };

		const update: UpdateFilter<ISubscription> = {
			$set: {
				alert: false,
				open: false,
				archived: true,
			},
		};

		return this.updateMany(query, update);
	}

	findArchivedByRoomId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({ rid: roomId, archived: true }, options);
	}

	findArchivedByUserId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({ 'u._id': userId, 'archived': true }, options);
	}

	unarchiveByIds(ids: string[]): Promise<UpdateResult | Document> {
		return this.updateMany(
			{ _id: { $in: ids } },
			{
				$set: {
					archived: false,
					open: true,
					alert: false,
				},
			},
		);
	}

	hideByRoomIdAndUserId(roomId: string, userId: string): Promise<UpdateResult> {
		const query = {
			'rid': roomId,
			'u._id': userId,
			'open': true,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				alert: false,
				open: false,
			},
		};

		return this.updateOne(query, update);
	}

	setAsUnreadByRoomIdAndUserId(roomId: string, userId: string, firstMessageUnreadTimestamp: Date): Promise<UpdateResult> {
		const query = {
			'rid': roomId,
			'u._id': userId,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				open: true,
				alert: true,
				ls: new Date(firstMessageUnreadTimestamp.getTime() - 1), // make sure last seen is before the first unread message
				unread: 1,
			},
		};

		return this.updateOne(query, update);
	}

	setCustomFieldsDirectMessagesByUserId(userId: string, fields: Record<string, any>): Promise<UpdateResult | Document> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
			't': 'd',
		};
		const update: UpdateFilter<ISubscription> = { $set: { customFields: fields } };

		return this.updateMany(query, update);
	}

	findByUserIdAndRoomType<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: ISubscription['u']['_id'],
		type: ISubscription['t'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'u._id': userId,
			't': type,
		};

		return this.find<T, O>(query, options);
	}

	findByNameAndRoomType<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		filter: Partial<Pick<ISubscription, 'name' | 't'>>,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		if (!filter.name && !filter.t) {
			throw new Error('invalid filter');
		}
		const query: Filter<ISubscription> = {
			...(filter.name && { name: filter.name }),
			...(filter.t && { t: filter.t }),
		};
		return this.find<T, O>(query, options);
	}

	setFavoriteByRoomIdAndUserId(roomId: string, userId: string, favorite?: boolean): Promise<UpdateResult> {
		if (favorite == null) {
			favorite = true;
		}
		const query = {
			'rid': roomId,
			'u._id': userId,
		};

		const update: UpdateFilter<ISubscription> = favorite ? { $set: { f: true }, $unset: { category: 1 } } : { $set: { f: false } };

		return this.updateOne(query, update);
	}

	setCategoryByRoomIdsAndUserId(roomIds: string[], userId: string, category: string | null): Promise<UpdateResult | Document> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
			'rid': { $in: roomIds },
			't': { $ne: 'l' },
		};

		const update: UpdateFilter<ISubscription> = category !== null ? { $set: { category, f: false } } : { $unset: { category: 1 } };

		return this.updateMany(query, update);
	}

	updateNameAndAlertByRoomId(roomId: string, name: string, fname: string): Promise<UpdateResult | Document> {
		const query = { rid: roomId };

		const update: UpdateFilter<ISubscription> = {
			$set: {
				name,
				fname,
				alert: true,
			},
		};

		return this.updateMany(query, update);
	}

	updateDisplayNameByRoomId(roomId: string, fname: string): Promise<UpdateResult | Document> {
		const query = { rid: roomId };

		const update: UpdateFilter<ISubscription> = {
			$set: {
				fname,
				name: fname,
			},
		};

		return this.updateMany(query, update);
	}

	updateFnameByRoomId(rid: string, fname: string): Promise<UpdateResult | Document> {
		const query = { rid };

		const update: UpdateFilter<ISubscription> = {
			$set: {
				fname,
			},
		};

		return this.updateMany(query, update);
	}

	updateNameAndFnameById(
		_id: string,
		name: string,
		fname: string,
		options?: { session?: ClientSession },
	): Promise<UpdateResult | Document> {
		const query = { _id };

		const update: UpdateFilter<ISubscription> = {
			$set: {
				name,
				fname,
			},
		};

		return this.updateMany(query, update, { session: options?.session });
	}

	setUserUsernameByUserId(userId: string, username: string): Promise<UpdateResult | Document> {
		const query = { 'u._id': userId };

		const update: UpdateFilter<ISubscription> = {
			$set: {
				'u.username': username,
			},
		};

		return this.updateMany(query, update);
	}

	updateDirectNameAndFnameByName(name: string, newName?: string, newFname?: string): Promise<UpdateResult | Document> {
		const query: Filter<ISubscription> = {
			name,
			t: 'd',
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				...(newName && { name: newName }),
				...(newFname && { fname: newFname }),
			},
		};

		return this.updateMany(query, update);
	}

	incGroupMentionsAndUnreadForRoomIdExcludingUserId(
		roomId: IRoom['_id'],
		senderId: IUser['_id'],
		incGroup = 1,
		incUnread = 1,
	): Promise<UpdateResult | Document> {
		const query = {
			'rid': roomId,
			'u._id': {
				$ne: senderId,
			},
			'ignored': { $ne: senderId },
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				alert: true,
				open: true,
			},
			$inc: {
				unread: incUnread,
				groupMentions: incGroup,
			},
		};

		return this.updateMany(query, update);
	}

	incUserMentionsAndUnreadForRoomIdAndUserIds(
		roomId: IRoom['_id'],
		userIds: IUser['_id'][],
		incUser: number,
		incUnread: number,
		senderId: IUser['_id'],
	): Promise<UpdateResult | Document> {
		const query = {
			'rid': roomId,
			'u._id': {
				$in: userIds,
			},
			'ignored': { $ne: senderId },
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				alert: true,
				open: true,
			},
			$inc: {
				unread: incUnread,
				userMentions: incUser,
			},
		};

		return this.updateMany(query, update);
	}

	ignoreUser({ _id, ignoredUser: ignored, ignore = true }: { _id: string; ignoredUser: string; ignore?: boolean }): Promise<UpdateResult> {
		const query = {
			_id,
		};
		const update: UpdateFilter<ISubscription> = {};
		if (ignore) {
			update.$addToSet = { ignored };
		} else {
			update.$pull = { ignored };
		}

		return this.updateOne(query, update);
	}

	setAlertForRoomIdAndUserIds(
		roomId: ISubscription['rid'],
		uids: ISubscription['u']['_id'][],
		senderId: IUser['_id'],
	): Promise<UpdateResult | Document> {
		const query = {
			'rid': roomId,
			'u._id': { $in: uids },
			'ignored': { $ne: senderId },
			'alert': { $ne: true },
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				alert: true,
			},
		};

		return this.updateMany(query, update);
	}

	setOpenForRoomIdAndUserIds(roomId: string, uids: string[]): Promise<UpdateResult | Document> {
		const query = {
			'rid': roomId,
			'u._id': { $in: uids },
			'open': { $ne: true },
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				open: true,
			},
		};
		return this.updateMany(query, update);
	}

	setLastReplyForRoomIdAndUserIds(roomId: IRoom['_id'], uids: IUser['_id'][], lr: Date): Promise<UpdateResult | Document> {
		const query = {
			'rid': roomId,
			'u._id': { $in: uids },
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				lr,
			},
		};
		return this.updateMany(query, update);
	}

	async setBlockedByRoomId(rid: string, blocked: string, blocker: string): Promise<UpdateResult[]> {
		const query = {
			rid,
			'u._id': blocked,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				blocked: true,
			},
		};

		const query2 = {
			rid,
			'u._id': blocker,
		};

		const update2: UpdateFilter<ISubscription> = {
			$set: {
				blocker: true,
			},
		};

		return Promise.all([this.updateOne(query, update), this.updateOne(query2, update2)]);
	}

	async unsetBlockedByRoomId(rid: string, blocked: string, blocker: string): Promise<UpdateResult[]> {
		const query = {
			rid,
			'u._id': blocked,
		};

		const update: UpdateFilter<ISubscription> = {
			$unset: {
				blocked: 1,
			},
		};

		const query2 = {
			rid,
			'u._id': blocker,
		};

		const update2: UpdateFilter<ISubscription> = {
			$unset: {
				blocker: 1,
			},
		};
		return Promise.all([this.updateOne(query, update), this.updateOne(query2, update2)]);
	}

	updateCustomFieldsByRoomId(rid: string, cfields: Record<string, any>): Promise<UpdateResult | Document> {
		const query = { rid };
		const customFields = cfields || {};
		const update: UpdateFilter<ISubscription> = {
			$set: {
				customFields,
			},
		};

		return this.updateMany(query, update);
	}

	updateTypeByRoomId(roomId: string, type: ISubscription['t']): Promise<UpdateResult | Document> {
		const query = { rid: roomId };

		const update: UpdateFilter<ISubscription> = {
			$set: {
				t: type,
			},
		};

		return this.updateMany(query, update);
	}

	/**
	 * @param {string} _id the subscription id
	 * @param {IRole['_id']} role the id of the role
	 */
	addRoleById(_id: string, role: string): Promise<UpdateResult> {
		const query = { _id };

		const update: UpdateFilter<ISubscription> = {
			$addToSet: {
				roles: role,
			},
		};

		return this.updateOne(query, update);
	}

	/**
	 * @param {string} _id the subscription id
	 * @param {IRole['_id']} role the id of the role
	 */
	removeRoleById(_id: string, role: string): Promise<UpdateResult> {
		const query = { _id };

		const update: UpdateFilter<ISubscription> = {
			$pull: {
				roles: role,
			},
		};

		return this.updateOne(query, update);
	}

	setArchivedForDMsWithUsername(username: string, archived: boolean): Promise<UpdateResult | Document> {
		const query: Filter<ISubscription> = {
			name: username,
			t: 'd',
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				archived,
			},
		};

		return this.updateMany(query, update);
	}

	setArchivedByUserId(userId: string, archived: boolean): Promise<UpdateResult | Document> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				archived,
			},
		};

		return this.updateMany(query, update);
	}

	clearNotificationUserPreferences(
		userId: string,
		notificationField: string,
		notificationOriginField: string,
	): Promise<UpdateResult | Document> {
		const query = {
			'u._id': userId,
			[notificationOriginField]: 'user',
		};

		const update: UpdateFilter<ISubscription> = {
			$unset: {
				[notificationOriginField]: 1,
				[notificationField]: 1,
			},
		};

		return this.updateMany(query, update);
	}

	updateNotificationUserPreferences(
		userId: string,
		userPref: string | number | boolean,
		notificationField: keyof ISubscription,
		notificationOriginField: keyof ISubscription,
	): Promise<UpdateResult | Document> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
			[notificationOriginField]: {
				$ne: 'subscription',
			},
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				[notificationField]: userPref,
				[notificationOriginField]: 'user',
			},
		};

		return this.updateMany(query, update);
	}

	findByUserPreferences<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: string,
		notificationOriginField: keyof ISubscription,
		notificationOriginValue: 'user' | 'subscription',
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const value = notificationOriginValue === 'user' ? 'user' : { $ne: 'subscription' };

		const query: Filter<ISubscription> = {
			'u._id': userId,
			[notificationOriginField]: value,
		};

		return this.find<T, O>(query, options);
	}

	updateUserHighlights(userId: string, userHighlights: any): Promise<UpdateResult | Document> {
		const query: Filter<ISubscription> = {
			'u._id': userId,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				userHighlights,
			},
		};

		return this.updateMany(query, update);
	}

	// INSERT
	async createWithRoomAndUser(room: IRoom, user: IUser, extraData: Partial<ISubscription> = {}): Promise<InsertOneResult<ISubscription>> {
		const subscription = {
			open: false,
			alert: false,
			unread: 0,
			userMentions: 0,
			groupMentions: 0,
			ts: room.ts,
			rid: room._id,
			name: room.name,
			...(room.fname && { fname: room.fname }),
			...(room.customFields && { customFields: room.customFields }),
			t: room.t,
			u: {
				_id: user._id,
				username: user.username,
				...(user.name && { name: user.name }),
			},
			...(room.prid && { prid: room.prid }),
			...extraData,
		};

		// @ts-expect-error - types not good :(
		const result = await this.insertOne(subscription);

		await Rooms.incUsersCountById(room._id, 1);

		if (!['d', 'l'].includes(room.t)) {
			await Users.addRoomByUserId(user._id, room._id);
		}

		return result;
	}

	async createWithRoomAndManyUsers(
		room: IRoom,
		users: { user: AtLeast<IUser, '_id' | 'username' | 'name' | 'settings'>; extraData: Record<string, any> }[] = [],
	): Promise<InsertManyResult<ISubscription>> {
		const subscriptions = users.map(({ user, extraData }) => ({
			open: false,
			alert: false,
			unread: 0,
			userMentions: 0,
			groupMentions: 0,
			ts: room.ts,
			rid: room._id,
			name: room.name,
			...(room.fname && { fname: room.fname }),
			...(room.customFields && { customFields: room.customFields }),
			t: room.t,
			u: {
				_id: user._id,
				username: user.username,
				...(user.name && { name: user.name }),
			},
			...(room.prid && { prid: room.prid }),
			...extraData,
		}));

		// @ts-expect-error - types not good :(
		return this.insertMany(subscriptions);
	}

	// REMOVE
	async removeByUserId(userId: string): Promise<number> {
		const query = {
			'u._id': userId,
		};

		const roomIds = (await this.findByUserId(userId).toArray()).map((s) => s.rid);

		const result = (await this.deleteMany(query)).deletedCount;

		if (typeof result === 'number' && result > 0) {
			await Rooms.incUsersCountNotDMsByIds(roomIds, -1);
		}

		await Users.removeAllRoomsByUserId(userId);

		return result;
	}

	async removeByRoomIdAndUserId(roomId: string, userId: string): Promise<ISubscription | null> {
		const query = {
			'rid': roomId,
			'u._id': userId,
		};

		const doc = await this.findOneAndDelete(query);

		if (doc) {
			await Rooms.incUsersCountById(roomId, -1);
		}

		await Users.removeRoomByUserId(userId, roomId);

		return doc;
	}

	removeInvitedByRoomIdAndUserId(roomId: string, userId: string): Promise<ISubscription | null> {
		const query = {
			'rid': roomId,
			'u._id': userId,
			'status': 'INVITED' as const,
		};

		return this.findOneAndDelete(query);
	}

	async removeByRoomIds(rids: string[], options?: { onTrash: (doc: ISubscription) => void }): Promise<DeleteResult> {
		const result = await this.deleteMany({ rid: { $in: rids } }, options);

		await Users.removeRoomByRoomIds(rids);

		return result;
	}

	// //////////////////////////////////////////////////////////////////
	// threads

	async addUnreadThreadByRoomIdAndUserIds(
		rid: string,
		users: string[],
		tmid: string,
		senderId: IUser['_id'],
		{ groupMention = false, userMention = false }: { groupMention?: boolean; userMention?: boolean } = {},
	): Promise<UpdateResult | Document | void> {
		if (!users) {
			return;
		}

		return this.updateMany(
			{
				'u._id': { $in: users },
				rid,
				'ignored': { $ne: senderId },
			},
			{
				$addToSet: {
					tunread: tmid,
					...(groupMention && { tunreadGroup: tmid }),
					...(userMention && { tunreadUser: tmid }),
				},
			},
		);
	}

	removeUnreadThreadByRoomIdAndUserId(rid: string, userId: string, tmid: string, clearAlert = false): Promise<UpdateResult> {
		const update: UpdateFilter<ISubscription> = {
			$pull: {
				tunread: tmid,
				tunreadGroup: tmid,
				tunreadUser: tmid,
			},
		};

		if (clearAlert) {
			update.$set = { alert: false };
		}

		return this.updateOne(
			{
				'u._id': userId,
				rid,
			},
			update,
		);
	}

	removeUnreadThreadsByRoomId(rid: string, tunread: string[]): Promise<UpdateResult | Document> {
		const query = {
			rid,
			tunread: { $in: tunread },
		};

		const update: UpdateFilter<ISubscription> = {
			$pullAll: {
				tunread,
				tunreadUser: tunread,
				tunreadGroup: tunread,
			},
		};

		return this.updateMany(query, update);
	}

	findUnreadThreadsByRoomId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: ISubscription['rid'],
		tunread: ISubscription['tunread'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			rid,
			tunread: { $in: tunread },
		};

		return this.find<T, O>(query, options);
	}

	openByRoomIdAndUserId(roomId: string, userId: string): Promise<UpdateResult> {
		const query = {
			'rid': roomId,
			'u._id': userId,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				open: true,
			},
		};

		return this.updateOne(query, update);
	}

	findUserFederatedRoomIds(userId: IUser['_id']): AggregationCursor<{ _id: IRoom['_id']; externalRoomId: string }> {
		return this.aggregate<{ _id: IRoom['_id']; externalRoomId: string }>([
			{
				$match: {
					'u._id': userId,
				},
			},
			{
				$lookup: {
					from: 'rocketchat_room',
					localField: 'rid',
					foreignField: '_id',
					as: 'room',
				},
			},
			{
				$match: {
					'room.federated': true,
				},
			},
			{
				$project: {
					_id: '$rid',
					externalRoomId: { $arrayElemAt: ['$room.federation.mrid', 0] },
				},
			},
		]);
	}

	async findInvitedSubscription(roomId: ISubscription['rid'], userId: ISubscription['u']['_id']): Promise<ISubscription | null> {
		return this.findOne({
			'rid': roomId,
			'u._id': userId,
			'status': 'INVITED',
		});
	}

	async acceptInvitationById(subscriptionId: string): Promise<UpdateResult> {
		return this.updateOne(
			{ _id: subscriptionId },
			{
				$unset: {
					status: 1,
					inviter: 1,
				},
				$set: {
					open: true,
					alert: false,
				},
			},
		);
	}

	async findOneBannedSubscription(roomId: ISubscription['rid'], userId: ISubscription['u']['_id']): Promise<ISubscription | null> {
		return this.findOne({
			'rid': roomId,
			'u._id': userId,
			'status': 'BANNED',
		});
	}

	async banByRoomIdAndUserId(roomId: string, userId: string): Promise<UpdateResult> {
		return this.updateOne(
			{ 'rid': roomId, 'u._id': userId },
			{
				$set: {
					status: 'BANNED' as const,
					open: false,
					alert: false,
				},
			},
		);
	}

	unbanToInvitedById(subId: string, inviter: Required<Pick<IUser, '_id' | 'username'>> & Pick<IUser, 'name'>): Promise<UpdateResult> {
		return this.updateOne(
			{ _id: subId, status: 'BANNED' },
			{ $set: { status: 'INVITED', open: true, unread: 1, userMentions: 1, groupMentions: 0, alert: true, inviter } },
		);
	}

	setAbacLastTimeCheckedByUserIdAndRoomId(userId: string, roomId: string, time: Date): Promise<UpdateResult> {
		const query = {
			'rid': roomId,
			'u._id': userId,
		};

		const update: UpdateFilter<ISubscription> = {
			$set: {
				abacLastTimeChecked: time,
			},
		};

		return this.updateOne(query, update);
	}

	setHistoryVisibleFromByRoomIdAndUserId(roomId: string, userId: string, historyVisibleFrom: Date): Promise<UpdateResult> {
		return this.updateOne({ 'rid': roomId, 'u._id': userId }, { $set: { historyVisibleFrom } });
	}

	unsetHistoryVisibleFromByRoomIdAndUserId(roomId: string, userId: string): Promise<UpdateResult> {
		return this.updateOne({ 'rid': roomId, 'u._id': userId }, { $unset: { historyVisibleFrom: 1 } });
	}

	findWithHistoryVisibleFromByRoomId(roomId: string): FindCursor<Pick<ISubscription, 'u' | 'historyVisibleFrom'>> {
		return this.find({ rid: roomId, historyVisibleFrom: { $exists: true } }, { projection: { u: 1, historyVisibleFrom: 1 } });
	}

	findWithHistoryVisibleFromByUserId(userId: string): FindCursor<Pick<ISubscription, 'rid' | 'historyVisibleFrom'>> {
		return this.find({ 'u._id': userId, 'historyVisibleFrom': { $exists: true } }, { projection: { rid: 1, historyVisibleFrom: 1 } });
	}

	findJoinedByUserId<T extends Document = ISubscription, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: ISubscription['u']['_id'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				'u._id': userId,
				'status': { $exists: false },
			},
			options,
		);
	}
}
