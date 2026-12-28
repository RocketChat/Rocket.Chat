import type { BannerPlatform, IBanner, Optional } from '@rocket.chat/core-typings';
import type { DeleteOptions, DeleteResult, Document, FindCursor, UpdateResult, InsertOneResult } from 'mongodb';

import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';
import type { IBaseModel } from './IBaseModel';

export interface IBannersModel extends IBaseModel<IBanner> {
	create(doc: Optional<IBanner, '_updatedAt'>): Promise<InsertOneResult<IBanner>>;

	findActiveByRoleOrId<T extends Document = IBanner, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roles: string[],
		platform: BannerPlatform,
		bannerId?: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;

	disable(bannerId: string, pendingNotificationId: string): Promise<UpdateResult>;

	createOrUpdate(banner: Optional<IBanner, '_updatedAt'>): Promise<UpdateResult>;

	clearPendingNotification(bannerId: string, pendingNotificationId: string | undefined): Promise<UpdateResult>;

	findByIds(bannerIds: string[]): FindCursor<IBanner>;

	findByCreatorExpiredBefore<T extends Document = IBanner, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		createdBy: Extract<IBanner['createdBy'], string>,
		date: Date,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;

	removeByCreatorExpiredBefore(
		createdBy: Extract<IBanner['createdBy'], string>,
		date: Date,
		options?: DeleteOptions,
	): Promise<DeleteResult>;
}
