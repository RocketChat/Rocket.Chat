import type { IContact, IUser } from '@rocket.chat/core-typings';
import { AVATAR_DELETE_CONCURRENCY, forEachWithConcurrency } from '@rocket.chat/exchange';
import type { ExchangeContactPhotoUpsert } from '@rocket.chat/exchange';
import { Avatars, Contacts } from '@rocket.chat/models';

import { FileUpload } from '../../../../../../server/lib/media/file-upload';

const store = () => FileUpload.getStore('Avatars');

export const saveContactAvatar = async (
	ownerId: IUser['_id'],
	contactId: IContact['_id'],
	{ data, contentType }: ExchangeContactPhotoUpsert,
): Promise<void> => {
	const current = await Avatars.findOneContactAvatar(contactId, { projection: { _id: 1 } });

	if (current) {
		await store().deleteById(current._id);
		await Contacts.unsetAvatarETags([contactId]);
	}

	const { etag } = await store().insert({ userId: ownerId, contactId, type: contentType, size: data.byteLength }, Buffer.from(data));

	if (etag) {
		await Contacts.setAvatarETag(contactId, etag);
	}
};

export const deleteContactAvatars = async (contactIds: IContact['_id'][]): Promise<void> => {
	if (!contactIds.length) {
		return;
	}

	const files = await Avatars.findContactAvatars(contactIds, { projection: { _id: 1, store: 1, contactId: 1 } }).toArray();

	if (!files.length) {
		return;
	}

	// Concurrent because on  every backend but the local ones that is a network round trip.
	await forEachWithConcurrency(files, AVATAR_DELETE_CONCURRENCY, async ({ _id, store: storeName, contactId }) => {
		if (!storeName) {
			return;
		}

		// The record is already in hand, so this skips the read `deleteById` would repeat.
		await FileUpload.getStoreByName(storeName).delete(_id);

		if (contactId) {
			await Contacts.unsetAvatarETags([contactId]);
		}
	});
};

export const deleteUserContactAvatars = async (uid: IUser['_id']): Promise<void> => {
	let failure: unknown;

	await forEachWithConcurrency(
		Avatars.findContactAvatarsByUserId(uid, { projection: { _id: 1, store: 1 } }),
		AVATAR_DELETE_CONCURRENCY,
		async ({ _id, store: storeName }) => {
			if (!storeName) {
				return;
			}

			try {
				await FileUpload.getStoreByName(storeName).delete(_id);
			} catch (err) {
				failure ??= err;
			}
		},
	);

	if (failure) {
		throw new Error('Could not delete every contact avatar of a deleted user', { cause: failure });
	}
};

export const deleteFolderContactAvatars = async (
	uid: IUser['_id'],
	folderId: string,
	externalIds?: { in: string[] } | { notIn: string[] },
): Promise<void> => {
	const contactIds: string[] = [];

	for await (const { _id } of Contacts.findImportedByFolder<Pick<IContact, '_id'>>(uid, folderId, externalIds, {
		projection: { _id: 1 },
	})) {
		contactIds.push(_id);
	}

	await deleteContactAvatars(contactIds);
};
