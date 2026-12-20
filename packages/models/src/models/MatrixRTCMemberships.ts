import type { IMatrixRTCMembership, IUser, IVideoConference, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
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
			{ key: { expiresAt: 1 } },
			{ key: { mrid: 1, local: 1 } },
			{ key: { 'notification.eventId': 1 }, sparse: true },
		];
	}

	findActiveBySession(mrid: string, slotId: string, now = new Date()): FindCursor<IMatrixRTCMembership> {
		return this.find({ mrid, slotId, expiresAt: { $gt: now } });
	}

	findOneActiveRemoteBySession(mrid: string, slotId: string, now = new Date()): Promise<Pick<IMatrixRTCMembership, '_id'> | null> {
		return this.findOne({ mrid, slotId, local: false, expiresAt: { $gt: now } }, { projection: { _id: 1 } });
	}

	findActiveByCallId(callId: IVideoConference['_id'], now = new Date()): FindCursor<IMatrixRTCMembership> {
		return this.find({ callId, expiresAt: { $gt: now } });
	}

	findOneActiveLocal(callId: IVideoConference['_id'], uid: IUser['_id'], now = new Date()): Promise<IMatrixRTCMembership | null> {
		return this.findOne({ callId, uid, local: true, expiresAt: { $gt: now } }, { sort: { joinedAt: -1 } });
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

	updateAnnouncementById(
		_id: IMatrixRTCMembership['_id'],
		{ eventId, expiresAt }: Pick<IMatrixRTCMembership, 'eventId' | 'expiresAt'>,
	): Promise<UpdateResult> {
		return this.updateOne({ _id }, { $set: { eventId, expiresAt } });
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
		return this.updateMany({ mrid, slotId, callId: { $ne: callId }, expiresAt: { $gt: now } }, { $set: { callId } });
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
