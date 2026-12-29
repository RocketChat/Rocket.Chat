import { Upload } from '@rocket.chat/core-services';
import type { IContact, IUser } from '@rocket.chat/core-typings';
import { Avatars, Contacts } from '@rocket.chat/models';

import type { ExchangeContactPhotoUpsert } from '../../definition/types.js';
import { forEachWithConcurrency } from '../forEachWithConcurrency.js';
import { AVATAR_DELETE_CONCURRENCY } from '../limits.js';

export const saveContactAvatar = async (
	ownerId: IUser['_id'],
	contactId: IContact['_id'],
	{ data, contentType }: ExchangeContactPhotoUpsert,
): Promise<void> => {
	const current = await Avatars.findOneContactAvatar(contactId, { projection: { _id: 1, store: 1 } });

	if (current?.store) {
		await Upload.deleteContactAvatar({ _id: current._id, store: current.store });
		await Contacts.unsetAvatarETags([contactId]);
	}

	const { etag } = await Upload.insertContactAvatar({ userId: ownerId, contactId, contentType, buffer: Buffer.from(data) });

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

		await Upload.deleteContactAvatar({ _id, store: storeName });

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
		async ({ _id, store }) => {
			if (!store) {
				return;
			}

			try {
				await Upload.deleteContactAvatar({ _id, store });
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
