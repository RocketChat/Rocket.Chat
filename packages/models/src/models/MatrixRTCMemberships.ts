import type {
	IMatrixRTCMembership,
	IUser,
	IVideoConference,
	MatrixRTCMembershipClaim,
	RocketChatRecordDeleted,
} from '@rocket.chat/core-typings';
import type { IMatrixRTCMembershipsModel, DocumentWithProjection, FindOptionsWithProjection } from '@rocket.chat/model-typings';
import type { Collection, Db, DeleteResult, Document, FindCursor, IndexDescription, UpdateResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class MatrixRTCMembershipsRaw extends BaseRaw<IMatrixRTCMembership> implements IMatrixRTCMembershipsModel {
	constructor(db: Db, trash?: Collection<RocketChatRecordDeleted<IMatrixRTCMembership>>) {
		super(db, 'matrix_rtc_memberships', trash);
	}

	protected override modelIndexes(): IndexDescription[] {
		return [
			{ key: { mrid: 1, slotId: 1, expiresAt: 1 } },
			{ key: { callId: 1, uid: 1 } },
			// One membership of this server's per user and conference, whichever instance announces it.
			{ key: { callId: 1, uid: 1 }, name: 'callId_1_uid_1_local', unique: true, partialFilterExpression: { local: true } },
			{ key: { expiresAt: 1 } },
			{ key: { mrid: 1, local: 1 } },
			{ key: { 'notification.eventId': 1 }, sparse: true },
		];
	}

	findActiveBySession(mrid: string, slotId: string, now = new Date()): FindCursor<IMatrixRTCMembership> {
		return this.find({ mrid, slotId, expiresAt: { $gt: now }, pending: { $exists: false } });
	}

	findOneActiveRemoteBySession(mrid: string, slotId: string, now = new Date()): Promise<Pick<IMatrixRTCMembership, '_id'> | null> {
		return this.findOne({ mrid, slotId, local: false, expiresAt: { $gt: now } }, { projection: { _id: 1 } });
	}

	findActiveByCallId(callId: IVideoConference['_id'], now = new Date()): FindCursor<IMatrixRTCMembership> {
		return this.find({ callId, expiresAt: { $gt: now }, pending: { $exists: false } });
	}

	findOneActiveLocal(callId: IVideoConference['_id'], uid: IUser['_id'], now = new Date()): Promise<IMatrixRTCMembership | null> {
		return this.findOne(
			{
				callId,
				uid,
				local: true,
				expiresAt: { $gt: now },
				pending: { $exists: false },
				$or: [{ leavingUntil: { $exists: false } }, { leavingUntil: { $gt: now } }],
			},
			{ sort: { joinedAt: -1 } },
		);
	}

	claimLocal(claim: MatrixRTCMembershipClaim, now = new Date()): Promise<IMatrixRTCMembership | null> {
		const { callId, uid } = claim;

		return this.findOneAndUpdate(
			{ callId, uid, local: true, $or: [{ expiresAt: { $lte: now } }, { leavingUntil: { $lte: now } }] },
			{
				$set: claim,
				$unset: {
					eventId: 1,
					hand: 1,
					notification: 1,
					refreshingUntil: 1,
					leavingUntil: 1,
					// A sticky claim may take the place of a compatibility membership, whose state key it must not keep.
					...(claim.stateKey === undefined && { stateKey: 1 }),
				},
			},
			{ upsert: true, returnDocument: 'after' },
		);
	}

	async setAnnouncedById(
		_id: IMatrixRTCMembership['_id'],
		deviceId: IMatrixRTCMembership['deviceId'],
		{ eventId, joinedAt, expiresAt }: Required<Pick<IMatrixRTCMembership, 'eventId' | 'joinedAt' | 'expiresAt'>>,
	): Promise<boolean> {
		const { modifiedCount } = await this.updateOne(
			{ _id, deviceId, pending: true },
			{ $set: { eventId, joinedAt, expiresAt }, $unset: { pending: 1 } },
		);
		return modifiedCount > 0;
	}

	async removeByIdAndDeviceId(_id: IMatrixRTCMembership['_id'], deviceId: IMatrixRTCMembership['deviceId']): Promise<boolean> {
		const { deletedCount } = await this.deleteOne({ _id, deviceId });
		return deletedCount > 0;
	}

	async removeClaimById(_id: IMatrixRTCMembership['_id'], deviceId: IMatrixRTCMembership['deviceId']): Promise<boolean> {
		const { deletedCount } = await this.deleteOne({ _id, deviceId, pending: true });
		return deletedCount > 0;
	}

	async markLeavingById(
		_id: IMatrixRTCMembership['_id'],
		deviceId: IMatrixRTCMembership['deviceId'],
		until: Date,
		now = new Date(),
	): Promise<boolean> {
		const { modifiedCount } = await this.updateOne(
			{
				_id,
				deviceId,
				pending: { $exists: false },
				$or: [{ leavingUntil: { $exists: false } }, { leavingUntil: { $lte: now } }],
			},
			{ $set: { leavingUntil: until } },
		);
		return modifiedCount > 0;
	}

	async claimRefreshById(_id: IMatrixRTCMembership['_id'], eventId: string, until: Date, now = new Date()): Promise<boolean> {
		const { modifiedCount } = await this.updateOne(
			{
				_id,
				eventId,
				leavingUntil: { $exists: false },
				$or: [{ refreshingUntil: { $exists: false } }, { refreshingUntil: { $lte: now } }],
			},
			{ $set: { refreshingUntil: until } },
		);
		return modifiedCount > 0;
	}

	findExpired(now = new Date()): FindCursor<IMatrixRTCMembership> {
		return this.find({ expiresAt: { $lte: now } });
	}

	removeExpiredByIds(ids: IMatrixRTCMembership['_id'][], now = new Date()): Promise<DeleteResult> {
		return this.deleteMany({ _id: { $in: ids }, expiresAt: { $lte: now } });
	}

	findLocalByCallIdAndUid(callId: IVideoConference['_id'], uid: IUser['_id']): FindCursor<IMatrixRTCMembership> {
		return this.find({ callId, uid, local: true });
	}

	findLocalByCallId(callId: IVideoConference['_id']): FindCursor<IMatrixRTCMembership> {
		return this.find({ callId, local: true });
	}

	async updateAnnouncementById(
		_id: IMatrixRTCMembership['_id'],
		deviceId: IMatrixRTCMembership['deviceId'],
		{ eventId, expiresAt }: Required<Pick<IMatrixRTCMembership, 'eventId' | 'expiresAt'>>,
	): Promise<boolean> {
		const { matchedCount } = await this.updateOne(
			{ _id, deviceId, leavingUntil: { $exists: false } },
			{ $set: { eventId, expiresAt }, $unset: { refreshingUntil: 1 } },
		);
		return matchedCount > 0;
	}

	findRemoteByRoom(mrid: string): FindCursor<IMatrixRTCMembership> {
		return this.find({ mrid, local: false });
	}

	findRemoteRoomIds(): Promise<string[]> {
		return this.distinct('mrid', { local: false });
	}

	async upsertRemote({
		joinedAt,
		...membership
	}: Omit<IMatrixRTCMembership, '_id' | '_updatedAt' | 'callId' | 'local'>): Promise<UpdateResult> {
		const { mrid, userId, mode, stateKey, memberId } = membership;
		const key = mode === 'compatibility' ? { stateKey } : { memberId };

		// A device that joined again under the same state key starts afresh: nothing of its earlier join carries over.
		// A sticky membership's key is its member id, fresh for every join, so a rejoin is a membership of its own.
		if (mode === 'compatibility') {
			await this.updateOne(
				{ mrid, userId, mode, stateKey, local: false, memberId: { $ne: memberId } },
				{ $set: { joinedAt }, $unset: { hand: 1, notification: 1 } },
			);
		}

		return this.updateOne(
			{ mrid, userId, mode, local: false, ...key },
			{ $set: { ...membership, local: false }, $setOnInsert: { joinedAt } },
			{ upsert: true },
		);
	}

	attachSessionToCall(mrid: string, slotId: string, callId: IVideoConference['_id'], now = new Date()): Promise<UpdateResult | Document> {
		return this.updateMany({ mrid, slotId, local: false, callId: { $ne: callId }, expiresAt: { $gt: now } }, { $set: { callId } });
	}

	findOneRemoteByUserId<T extends Document = IMatrixRTCMembership, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		mrid: string,
		userId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>({ mrid, userId, local: false }, options);
	}

	findOneLatestLiveRemoteByUserId(mrid: string, userId: string, now = new Date()): Promise<IMatrixRTCMembership | null> {
		return this.findOne({ mrid, userId, local: false, expiresAt: { $gt: now } }, { sort: { joinedAt: -1 } });
	}

	setNotificationById(
		_id: IMatrixRTCMembership['_id'],
		notification: NonNullable<IMatrixRTCMembership['notification']>,
	): Promise<UpdateResult> {
		return this.updateOne({ _id }, { $set: { notification: { ...notification, rungAt: new Date() } } });
	}

	findOneByNotificationEventId(eventId: string): Promise<IMatrixRTCMembership | null> {
		return this.findOne({ 'notification.eventId': eventId });
	}

	setHandById(_id: IMatrixRTCMembership['_id'], hand: IMatrixRTCMembership['hand'] | null): Promise<UpdateResult> {
		return this.updateOne({ _id }, hand ? { $set: { hand } } : { $unset: { hand: 1 } });
	}

	async raiseHandById(
		_id: IMatrixRTCMembership['_id'],
		membershipEventId: string,
		hand: NonNullable<IMatrixRTCMembership['hand']>,
	): Promise<boolean> {
		const { modifiedCount } = await this.updateOne({ _id, eventId: membershipEventId, hand: { $exists: false } }, { $set: { hand } });
		return modifiedCount > 0;
	}

	async moveHandById(
		_id: IMatrixRTCMembership['_id'],
		fromHandEventId: string,
		hand: NonNullable<IMatrixRTCMembership['hand']>,
	): Promise<boolean> {
		const { modifiedCount } = await this.updateOne({ _id, 'hand.eventId': fromHandEventId }, { $set: { hand } });
		return modifiedCount > 0;
	}

	async lowerHandById(_id: IMatrixRTCMembership['_id'], handEventId: string): Promise<boolean> {
		const { modifiedCount } = await this.updateOne({ _id, 'hand.eventId': handEventId }, { $unset: { hand: 1 } });
		return modifiedCount > 0;
	}

	findOneRemoteByHandEventId(mrid: string, eventId: string): Promise<IMatrixRTCMembership | null> {
		return this.findOne({ mrid, 'local': false, 'hand.eventId': eventId });
	}

	findOneRemoteRinging(callId: IVideoConference['_id'], userId: string): Promise<IMatrixRTCMembership | null> {
		return this.findOne({ callId, 'local': false, 'notification.userIds': userId }, { sort: { 'notification.rungAt': -1 } });
	}

	findOneRemoteByEventIdAndUserId<
		T extends Document = IMatrixRTCMembership,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(mrid: string, eventId: string, userId: string, options?: O): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>({ mrid, eventId, userId, local: false }, options);
	}
}
