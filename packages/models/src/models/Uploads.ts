import type { IUpload, RocketChatRecordDeleted, IRoom } from '@rocket.chat/core-typings';
import type { FindPaginated, IUploadsModel, DocumentWithProjection, FindOptionsWithProjection } from '@rocket.chat/model-typings';
import type {
	Collection,
	ClientSession,
	ReadPreferenceLike,
	FindCursor,
	Db,
	IndexDescription,
	WithId,
	Filter,
	FindOptions,
	UpdateResult,
	Document,
} from 'mongodb';

import { BaseUploadModelRaw } from './BaseUploadModel';

export class UploadsRaw extends BaseUploadModelRaw implements IUploadsModel {
	constructor(db: Db, trash?: Collection<RocketChatRecordDeleted<IUpload>>) {
		super(db, 'uploads', trash);
	}

	async getTotalSize(readPreference: ReadPreferenceLike): Promise<number> {
		const [result] = await this.aggregate<{ total: number }>([{ $group: { _id: null, total: { $sum: '$size' } } }], {
			readPreference,
		}).toArray();
		return result?.total ?? 0;
	}

	protected override modelIndexes(): IndexDescription[] {
		return [
			...super.modelIndexes(),
			{ key: { uploadedAt: -1 } },
			{ key: { rid: 1, _hidden: 1, typeGroup: 1 } },
			{ key: { 'federation.mediaId': 1, 'federation.serverName': 1 }, unique: true, sparse: true },
			{ key: { message_id: 1 }, unique: true, partialFilterExpression: { 'federation.encrypted': true, 'message_id': { $exists: true } } },
			{ key: { rid: 1, message_id: 1 }, partialFilterExpression: { 'federation.encrypted': true } },
			{ key: { userId: 1 }, partialFilterExpression: { 'federation.encrypted': true } },
		];
	}

	findByFederationMediaIdAndServerName(mediaId: string, serverName: string): Promise<IUpload | null> {
		return this.findOne({
			'federation.mediaId': mediaId,
			'federation.serverName': serverName,
			'$or': [{ 'federation.encrypted': { $ne: true } }, { _hidden: { $ne: true }, expiresAt: { $exists: false } }],
		});
	}

	claimMatrixMedia(
		mediaId: string,
		serverName: string,
		rid: string,
		mrid: string,
		userId: string,
		messageId: string,
		session: ClientSession,
	): Promise<Pick<IUpload, '_id' | 'expiresAt'> | null> {
		return this.findOneAndUpdate(
			{
				rid,
				userId,
				'complete': true,
				'_hidden': { $ne: true },
				'message_id': { $exists: false },
				'expiresAt': { $gt: new Date() },
				'federation.encrypted': true,
				'federation.mediaId': mediaId,
				'federation.serverName': serverName,
				'federation.mrid': mrid,
				'federation.mxcUri': `mxc://${serverName}/${mediaId}`,
			},
			{ $set: { message_id: messageId }, $unset: { expiresAt: 1 } },
			{ session, returnDocument: 'before', projection: { expiresAt: 1 } },
		);
	}

	releaseMatrixMedia(
		{ _id, expiresAt }: { _id: string; expiresAt: Date },
		messageId: string,
		rid: string,
		mrid: string,
		userId: string,
		session: ClientSession,
	): Promise<UpdateResult> {
		return this.updateOne(
			{
				_id,
				rid,
				userId,
				'message_id': messageId,
				'expiresAt': { $exists: false },
				'federation.encrypted': true,
				'federation.mrid': mrid,
			},
			{ $unset: { message_id: 1 }, $set: { expiresAt } },
			{ session },
		);
	}

	findMatrixMediaByRoomId(rid: string): FindCursor<Pick<IUpload, '_id' | 'message_id'>> {
		return this.find({ rid, 'federation.encrypted': true }, { projection: { _id: 1, message_id: 1 } });
	}

	findMatrixMediaByUserId(userId: string): FindCursor<Pick<IUpload, '_id'>> {
		return this.find({ userId, 'federation.encrypted': true }, { projection: { _id: 1 } });
	}

	findMatrixMediaByMessageIds(ids: string[]): FindCursor<Pick<IUpload, '_id' | 'federation'>> {
		return this.find(
			{ 'message_id': { $in: ids }, 'federation.encrypted': true },
			{ projection: { '_id': 1, 'federation.mediaId': 1 }, readPreference: 'primary' },
		);
	}

	hideFilesByIds(ids: string[]): Promise<UpdateResult> {
		return this.updateMany({ _id: { $in: ids } }, { $set: { _hidden: true } });
	}

	setFederationInfo(fileId: IUpload['_id'], info: Required<IUpload>['federation']): Promise<UpdateResult> {
		return this.updateOne({ _id: fileId }, { $set: { federation: info } });
	}

	setFederationRoomInfo(fileId: IUpload['_id'], rid: IRoom['_id'], mrid: string): Promise<UpdateResult> {
		return this.updateOne({ _id: fileId }, { $set: { rid, 'federation.mrid': mrid } });
	}

	findPaginatedWithoutThumbs(query: Filter<IUpload> = {}, options?: FindOptions<IUpload>): FindPaginated<FindCursor<WithId<IUpload>>> {
		return this.findPaginated(
			{
				'typeGroup': { $ne: 'thumb' },
				...query,
				'_hidden': { $ne: true },
				'federation.encrypted': { $ne: true },
			},
			options,
		);
	}

	private confirmedUploadsInRoomQuery(rid: IRoom['_id']): Filter<IUpload> {
		return {
			rid,
			_hidden: { $ne: true },
			expiresAt: { $exists: false },
		};
	}

	findOneConfirmedImageByIdAndRoomId(_id: IUpload['_id'], rid: IRoom['_id']): Promise<IUpload | null> {
		return this.findOne({
			_id,
			...this.confirmedUploadsInRoomQuery(rid),
			$or: [{ typeGroup: 'image' }, { content: { $exists: true } }],
		});
	}

	findConfirmedImagesByRoomId(
		rid: IRoom['_id'],
		uploadedAt?: Date,
		options: Omit<FindOptions<IUpload>, 'sort'> = {},
	): FindPaginated<FindCursor<WithId<IUpload>>> {
		return this.findPaginated(
			{
				...this.confirmedUploadsInRoomQuery(rid),
				typeGroup: 'image',
				...(Boolean(uploadedAt) && {
					uploadedAt: {
						$lte: uploadedAt,
					},
				}),
			},
			{
				...options,
				sort: { uploadedAt: -1, _id: -1 },
			},
		);
	}

	findConfirmedImagesByRoomIdUploadedAfter(
		rid: IRoom['_id'],
		uploadedAt: Date,
		options: Omit<FindOptions<IUpload>, 'sort'> = {},
	): FindPaginated<FindCursor<WithId<IUpload>>> {
		return this.findPaginated(
			{
				...this.confirmedUploadsInRoomQuery(rid),
				typeGroup: 'image',
				uploadedAt: { $gt: uploadedAt },
			},
			{
				...options,
				sort: { uploadedAt: 1, _id: 1 },
			},
		);
	}

	findAllByOriginalFileId<T extends Document = IUpload, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		originalFileId: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({ originalFileId }, options);
	}
}
