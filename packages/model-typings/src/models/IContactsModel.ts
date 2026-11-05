import type { ContactSyncProvider, IContact, IContactPublic, IUser } from '@rocket.chat/core-typings';
import type { DeleteResult, Document, FindCursor, UpdateResult } from 'mongodb';

import type { FindPaginated, IBaseModel, InsertionModel } from './IBaseModel.js';
import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection.js';

export type ImportedContact = Omit<
	InsertionModel<IContact>,
	'_id' | 'source' | 'externalId' | 'folderId' | 'syncProvider' | 'lastSyncAt'
> & {
	externalId: string;
	folderId: string;
	syncProvider: ContactSyncProvider;
};

export type LocalContact = Omit<
	InsertionModel<IContact>,
	'_id' | 'source' | 'officeLocation' | 'categories' | 'favorite' | 'syncProvider' | 'externalId' | 'folderId' | 'lastSyncAt'
>;

export type LocalContactUpdate = Omit<LocalContact, 'uid'>;

export type ContactBulkUpsertResult = { matchedCount: number; modifiedCount: number; upsertedCount: number };

export interface IContactsModel extends IBaseModel<IContact> {
	findPaginatedByUserId<P extends Document = IContact, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		uid: IUser['_id'],
		text: string | undefined,
		options: O,
		source?: IContact['source'],
		favorite?: boolean,
	): FindPaginated<FindCursor<DocumentWithProjection<P, O>>>;
	findOneByUserIdAndPhone(
		uid: IUser['_id'],
		phone: { e164: string } | { raw: string },
		source?: IContact['source'],
	): Promise<Pick<IContact, '_id' | 'displayName'> | null>;
	findOneOwnedByUserId(uid: IUser['_id'], contactId: IContact['_id'], source?: IContact['source']): Promise<IContactPublic | null>;
	countImportedByUserId(uid: IUser['_id']): Promise<number>;
	createLocal(contact: LocalContact): Promise<IContactPublic | null>;
	updateLocal(uid: IUser['_id'], contactId: IContact['_id'], contact: LocalContactUpdate): Promise<IContactPublic | null>;
	deleteLocal(uid: IUser['_id'], contactId: IContact['_id']): Promise<DeleteResult>;
	setFavorite(uid: IUser['_id'], contactId: IContact['_id'], favorite: boolean): Promise<UpdateResult>;
	setAvatarETag(contactId: IContact['_id'], avatarETag: string): Promise<UpdateResult>;
	unsetAvatarETags(contactIds: IContact['_id'][]): Promise<Document | UpdateResult>;
	bulkUpsertImported(contacts: ImportedContact[], lastSyncAt: Date): Promise<ContactBulkUpsertResult>;
	findImportedByFolder<P extends Document = IContact, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		uid: IUser['_id'],
		folderId: string,
		externalIds?: { in: string[] } | { notIn: string[] },
		options?: O,
	): FindCursor<DocumentWithProjection<P, O>>;
	deleteImportedByExternalIds(uid: IUser['_id'], folderId: string, externalIds: string[]): Promise<DeleteResult>;
	deleteImportedOutsideSet(uid: IUser['_id'], folderId: string, keepExternalIds: string[]): Promise<DeleteResult>;
	deleteImportedByFolder(uid: IUser['_id'], folderId: string): Promise<DeleteResult>;
	deleteByUserId(uid: IUser['_id']): Promise<DeleteResult>;
}
