import type { IUpload, RocketChatRecordDeleted, IRoom } from '@rocket.chat/core-typings';
import type { FindPaginated, IUploadsModel, DocumentWithProjection, FindOptionsWithProjection } from '@rocket.chat/model-typings';
import type {
	Collection,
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
			{ key: { originalFileId: 1 }, partialFilterExpression: { originalFileId: { $exists: true } } },
			{ key: { 'federation.mediaId': 1, 'federation.serverName': 1 }, unique: true, sparse: true },
		];
	}

	findByFederationMediaIdAndServerName(mediaId: string, serverName: string): Promise<IUpload | null> {
		return this.findOne({ 'federation.mediaId': mediaId, 'federation.serverName': serverName });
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
				typeGroup: { $ne: 'thumb' },
				...query,
				_hidden: { $ne: true },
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

	findThumbnailsByOriginalFileIds<T extends Document = IUpload, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		originalFileIds: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({ originalFileId: { $in: originalFileIds }, typeGroup: 'thumb' }, options);
	}
}
