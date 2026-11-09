import type {
	VideoConference,
	IGroupVideoConference,
	ILivechatVideoConference,
	IUser,
	IRoom,
	RocketChatRecordDeleted,
	IVoIPVideoConference,
	VideoConferenceLeaveReason,
	VideoConferenceMemberFederation,
} from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import type {
	FindPaginated,
	InsertionModel,
	IVideoConferenceModel,
	DocumentWithProjection,
	FindOptionsWithProjection,
} from '@rocket.chat/model-typings';
import type {
	FindCursor,
	UpdateOptions,
	UpdateFilter,
	UpdateResult,
	IndexDescription,
	Collection,
	Db,
	CountDocumentsOptions,
	Document,
} from 'mongodb';

import { BaseRaw } from './BaseRaw.js';

export class VideoConferenceRaw extends BaseRaw<VideoConference> implements IVideoConferenceModel {
	constructor(db: Db, trash?: Collection<RocketChatRecordDeleted<VideoConference>>) {
		super(db, 'video_conference', trash);
	}

	protected override modelIndexes(): IndexDescription[] {
		return [
			{ key: { rid: 1, createdAt: 1 }, unique: false },
			{ key: { type: 1, status: 1 }, unique: false },
			// `createdAt` is part of the key so the `$or: [{ rid }, { discussionRid }]` listing below can be
			// served by an index-ordered merge instead of a blocking in-memory sort of the whole room history.
			{ key: { discussionRid: 1, createdAt: 1 }, unique: false },
			// Partial, so it holds only the live conferences. Queries must name these exact statuses to be
			// eligible for it; `endedAt: { $exists: false }` alone could not anchor an index at all.
			{
				key: { status: 1, createdAt: -1 },
				unique: false,
				partialFilterExpression: { status: { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] } },
			},
			// One running conference per federated session, whichever instance creates it.
			{
				key: { 'federation.mrid': 1, 'federation.slotId': 1 },
				unique: true,
				partialFilterExpression: {
					'status': { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] },
					'federation.mrid': { $exists: true },
				},
			},
		];
	}

	public findPaginatedByRoomId(
		rid: IRoom['_id'],
		{ offset, count }: { offset?: number; count?: number } = {},
	): FindPaginated<FindCursor<VideoConference>> {
		// Matches conferences started in this room (`rid`) and those whose discussion *is* this room
		// (`discussionRid`), so a discussion resolves the conference it belongs to — its members may have no
		// access to the parent room the conference originated in.
		return this.findPaginated<VideoConference>(
			{ $or: [{ rid }, { discussionRid: rid }] },
			{
				sort: { createdAt: -1 },
				skip: offset,
				limit: count,
				projection: {
					providerData: 0,
				},
			},
		);
	}

	public async findAllLongRunning(minDate: Date): Promise<FindCursor<Pick<VideoConference, '_id'>>> {
		return this.find(
			{
				createdAt: {
					$lte: minDate,
				},
				endedAt: {
					$exists: false,
				},
			},
			{
				projection: {
					_id: 1,
				},
			},
		);
	}

	public async countByTypeAndStatus(
		type: VideoConference['type'],
		status: VideoConferenceStatus,
		options: CountDocumentsOptions,
	): Promise<number> {
		return this.countDocuments(
			{
				type,
				status,
			},
			options,
		);
	}

	public async createDirect({
		providerName,
		...callDetails
	}: Pick<VideoConference, 'rid' | 'createdBy' | 'providerName'>): Promise<string> {
		const call: InsertionModel<VideoConference> = {
			type: 'direct',
			users: [],
			messages: {},
			status: VideoConferenceStatus.CALLING,
			createdAt: new Date(),
			providerName: providerName.toLowerCase(),
			ringing: true,
			...callDetails,
		};

		return (await this.insertOne(call)).insertedId;
	}

	public async createGroup({
		providerName,
		...callDetails
	}: Required<Pick<IGroupVideoConference, 'rid' | 'title' | 'createdBy' | 'providerName' | 'ringing'>>): Promise<string> {
		const call: InsertionModel<IGroupVideoConference> = {
			type: 'videoconference',
			users: [],
			messages: {},
			status: VideoConferenceStatus.STARTED,
			anonymousUsers: 0,
			createdAt: new Date(),
			providerName: providerName.toLowerCase(),
			...callDetails,
		};

		return (await this.insertOne(call)).insertedId;
	}

	public async createLivechat({
		providerName,
		...callDetails
	}: Required<Pick<ILivechatVideoConference, 'rid' | 'createdBy' | 'providerName'>>): Promise<string> {
		const call: InsertionModel<ILivechatVideoConference> = {
			type: 'livechat',
			users: [],
			messages: {},
			status: VideoConferenceStatus.STARTED,
			createdAt: new Date(),
			providerName: providerName.toLowerCase(),
			...callDetails,
		};

		return (await this.insertOne(call)).insertedId;
	}

	public async createVoIP(call: InsertionModel<IVoIPVideoConference>): Promise<string | undefined> {
		const { externalId, ...data } = call;

		const doc = await this.findOneAndUpdate({ externalId }, { $set: data }, { upsert: true, returnDocument: 'after' });
		return doc?._id;
	}

	public updateOneById(
		_id: string,
		update: UpdateFilter<VideoConference> | Partial<VideoConference>,
		options?: UpdateOptions,
	): Promise<UpdateResult> {
		return this.updateOne({ _id }, update, options);
	}

	public async setEndedById(callId: string, endedBy?: { _id: string; name: string; username: string }, endedAt?: Date): Promise<void> {
		await this.updateOneById(callId, {
			$set: {
				endedBy,
				endedAt: endedAt || new Date(),
			},
		});
	}

	public async setDataById(callId: string, data: Partial<Omit<VideoConference, '_id'>>): Promise<void> {
		await this.updateOneById(callId, {
			$set: data,
		});
	}

	public async setRingingById(callId: string, ringing: boolean): Promise<void> {
		await this.updateOneById(callId, {
			$set: {
				ringing,
			},
		});
	}

	public async setStatusById(callId: string, status: VideoConference['status']): Promise<void> {
		await this.updateOneById(callId, {
			$set: {
				status,
			},
		});
	}

	public async setUrlById(callId: string, url: string): Promise<void> {
		await this.updateOneById(callId, {
			$set: {
				url,
			},
		});
	}

	public async setTitleById(callId: string, title: string): Promise<void> {
		await this.updateOneById(callId, {
			$set: {
				title,
			},
		});
	}

	public async setProviderDataById(callId: string, providerData: Record<string, any> | undefined): Promise<void> {
		await this.updateOneById(callId, {
			...(providerData
				? {
						$set: {
							providerData,
						},
					}
				: {
						$unset: {
							providerData: 1 as const,
						},
					}),
		});
	}

	/**
	 * Adds a member to the conference, doing nothing if they are already one.
	 *
	 * The guard is in the query rather than a read-then-write: `$addToSet` compares whole documents, so a
	 * mutated entry would stop matching and a second call would append a duplicate.
	 */
	public async addMemberById(
		callId: string,
		user: Required<Pick<IUser, '_id' | 'name' | 'username' | 'avatarETag'>> & { ts?: Date },
	): Promise<void> {
		await this.updateOne(
			{ '_id': callId, 'users._id': { $ne: user._id } },
			{
				$push: {
					users: {
						_id: user._id,
						username: user.username,
						name: user.name,
						avatarETag: user.avatarETag,
						ts: user.ts || new Date(),
						// Being a member is not being in the call. Whoever is arriving says so with `setUserJoinedById`.
						joined: false,
					},
				},
			},
		);
	}

	/**
	 * Marks an existing member as being in the call, mutating their entry in place. A member of another server arrives
	 * with where they publish, so they are never on the roster as present without it.
	 */
	public async setUserJoinedById(
		callId: string,
		uid: IUser['_id'],
		joinedAt = new Date(),
		federation?: VideoConferenceMemberFederation,
	): Promise<void> {
		await this.updateOne({ _id: callId }, this.joinUpdateFor(joinedAt, federation), { arrayFilters: [{ 'user._id': uid }] });
	}

	public async setUserJoinedInOngoingCallById(
		callId: string,
		uid: IUser['_id'],
		joinedAt = new Date(),
		federation?: VideoConferenceMemberFederation,
	): Promise<boolean> {
		const { matchedCount } = await this.updateOne({ _id: callId, endedAt: { $exists: false } }, this.joinUpdateFor(joinedAt, federation), {
			arrayFilters: [{ 'user._id': uid }],
		});
		return matchedCount > 0;
	}

	public async setEndedIfEmptyById(callId: string, endedAt = new Date(), leftBefore?: Date): Promise<boolean> {
		const { modifiedCount } = await this.updateOne(
			{
				_id: callId,
				endedAt: { $exists: false },
				users: {
					$not: {
						$elemMatch: {
							$or: [{ joined: { $ne: false }, leftAt: null }, ...(leftBefore ? [{ leftAt: { $gt: leftBefore } }] : [])],
						},
					},
				},
			},
			{ $set: { endedAt, status: VideoConferenceStatus.ENDED } },
		);
		return modifiedCount > 0;
	}

	private joinUpdateFor(joinedAt: Date, federation?: VideoConferenceMemberFederation): UpdateFilter<VideoConference> {
		return {
			// Joining is the first renewal of the member's presence lease: it is the strongest evidence there
			// is that they are in the call, and stamping it here saves a second write to say so.
			$set: {
				'users.$[user].joined': true,
				'users.$[user].joinedAt': joinedAt,
				'users.$[user].lastSeenAt': joinedAt,
				...(federation && { 'users.$[user].federation': federation }),
			},
			// Rejoining makes an earlier departure meaningless: leaving it behind would report the member as
			// gone while they are on the call, and could end the call under them.  Clearing ringingAt stops
			// the caller's ringback tone — the person answered.
			$unset: { 'users.$[user].leftAt': 1, 'users.$[user].leftReason': 1, 'users.$[user].ringingAt': 1 },
		};
	}

	/**
	 * Renews a member's presence lease, reviving an inferred departure but never a reported one.
	 *
	 * `null` when nothing matched: the call ended, the member is unknown, or they reported leaving. Those
	 * conditions live in the query, so a stale renewal matches nothing.
	 */
	public async renewUserPresenceById(
		callId: string,
		uid: IUser['_id'],
		lastSeenAt = new Date(),
		inferredReasons: VideoConferenceLeaveReason[] = ['timeout'],
	): Promise<{ revived: boolean; joined: boolean; rid: IRoom['_id']; providerName: string } | null> {
		const before = await this.findOneAndUpdate(
			{
				_id: callId,
				endedAt: { $exists: false },
				users: { $elemMatch: { _id: uid, $or: [{ leftAt: { $exists: false } }, { leftReason: { $in: inferredReasons } }] } },
			},
			{
				$set: { 'users.$[user].lastSeenAt': lastSeenAt },
				$unset: { 'users.$[user].leftAt': 1, 'users.$[user].leftReason': 1 },
			},
			{
				arrayFilters: [{ 'user._id': uid }],
				returnDocument: 'before',
				projection: { users: 1, rid: 1, providerName: 1 },
			},
		);

		if (!before) {
			return null;
		}

		const member = before.users.find(({ _id }) => _id === uid);
		return {
			revived: !!member?.leftAt && !!member.leftReason && inferredReasons.includes(member.leftReason),
			joined: member?.joined !== false,
			rid: before.rid,
			providerName: before.providerName,
		};
	}

	/** Records that we just rang these members, so every client can tell a ringing phone from a silent one. */
	public async setUsersRingingById(callId: string, uids: IUser['_id'][], ringingAt = new Date()): Promise<void> {
		if (!uids.length) {
			return;
		}

		await this.updateOne(
			{ _id: callId },
			{ $set: { 'users.$[user].ringingAt': ringingAt } },
			{ arrayFilters: [{ 'user._id': { $in: uids } }] },
		);
	}

	public setMemberFederationById(callId: string, uid: IUser['_id'], federation: VideoConferenceMemberFederation): Promise<UpdateResult> {
		// Matching only a different entry keeps an identical write from counting as a change.
		return this.updateOne(
			{ _id: callId, users: { $elemMatch: { _id: uid, federation: { $ne: federation } } } },
			{ $set: { 'users.$.federation': federation } },
		);
	}

	/** `reason` is written only when there is something to say: an absent one reads as reported. */
	public async setUserLeftById(callId: string, uid: IUser['_id'], leftAt = new Date(), reason?: VideoConferenceLeaveReason): Promise<void> {
		await this.updateOne(
			{ _id: callId },
			{
				$set: { 'users.$[user].leftAt': leftAt, ...(reason && { 'users.$[user].leftReason': reason }) },
				// A reported departure must clear a leftover inferred one, or a stale heartbeat could still revive
				// it: `renewUserPresenceById` treats an inferred reason as permission to undo the departure.
				...(!reason && { $unset: { 'users.$[user].leftReason': 1 } }),
			},
			{ arrayFilters: [{ 'user._id': uid }] },
		);
	}

	/** Records that an existing member dismissed the call, mutating their entry in place. */
	public async setUserDeclinedById(callId: string, uid: IUser['_id'], declinedAt = new Date()): Promise<void> {
		await this.updateOne(
			{ _id: callId },
			{ $set: { 'users.$[user].declined': true, 'users.$[user].declinedAt': declinedAt } },
			{ arrayFilters: [{ 'user._id': uid }] },
		);
	}

	public async setMessageById(callId: string, messageType: keyof VideoConference['messages'], messageId: string): Promise<void> {
		await this.updateOneById(callId, {
			$set: {
				[`messages.${messageType}`]: messageId,
			},
		});
	}

	public async updateUserReferences(userId: IUser['_id'], username: IUser['username'], name: IUser['name']): Promise<void> {
		await this.updateMany(
			{
				'users._id': userId,
			},
			{
				$set: {
					'users.$.name': name,
					'users.$.username': username,
				},
			},
		);

		await this.updateMany(
			{
				'createdBy._id': userId,
			},
			{
				$set: {
					'createdBy.name': name,
					'createdBy.username': username,
				},
			},
		);

		await this.updateMany(
			{
				'endedBy._id': userId,
			},
			{
				$set: {
					'endedBy.name': name,
					'endedBy.username': username,
				},
			},
		);
	}

	public async increaseAnonymousCount(callId: IGroupVideoConference['_id']): Promise<void> {
		await this.updateOne(
			{ _id: callId },
			{
				$inc: {
					anonymousUsers: 1,
				},
			},
		);
	}

	public async setDiscussionRidById(callId: string, discussionRid: IRoom['_id']): Promise<void> {
		await this.updateOne({ _id: callId }, { $set: { discussionRid } });
	}

	public async unsetDiscussionRidById(callId: string): Promise<void> {
		await this.updateOne({ _id: callId }, { $unset: { discussionRid: true } });
	}

	public async unsetDiscussionRid(discussionRid: IRoom['_id']): Promise<void> {
		await this.updateMany(
			{
				discussionRid,
			},
			{
				$unset: {
					discussionRid: 1,
				},
			},
		);
	}

	/**
	 * Every call still open, with what the presence sweep needs to judge it.
	 *
	 * Deliberately unscoped by provider or age: any open call has leases to check.
	 */
	public findActiveWithMembers(): FindCursor<Pick<VideoConference, '_id' | 'rid' | 'users' | 'providerName'>> {
		return this.find(
			{
				status: { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] },
				endedAt: { $exists: false },
			},
			{ projection: { _id: 1, rid: 1, users: 1, providerName: 1 } },
		);
	}

	public findActiveFederated<T extends Document = VideoConference, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				'status': { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] },
				'endedAt': { $exists: false },
				'federation.mrid': { $exists: true },
			},
			options,
		);
	}

	public async setEndedStatusOfEndedByFederationSession(mrid: string, slotId: string): Promise<boolean> {
		const { modifiedCount } = await this.updateMany(
			{
				'federation.mrid': mrid,
				'federation.slotId': slotId,
				'status': { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] },
				'endedAt': { $exists: true },
			},
			{ $set: { status: VideoConferenceStatus.ENDED } },
		);
		return modifiedCount > 0;
	}

	public findOneActiveByFederationSession<
		T extends Document = VideoConference,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(mrid: string, slotId: string, options?: O): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>(
			{
				'federation.mrid': mrid,
				'federation.slotId': slotId,
				'status': { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] },
				'endedAt': { $exists: false },
			},
			options,
		);
	}
}
