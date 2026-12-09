import type { IUser } from '@rocket.chat/core-typings';
import { Contacts, ExchangeContactSyncState } from '@rocket.chat/models';

import { deleteUserContactAvatars } from '../exchange/sync/contacts/contactAvatars';

export const deleteUserContacts = async (uid: IUser['_id']): Promise<void> => {
	await Contacts.deleteByUserId(uid);
	await ExchangeContactSyncState.deleteByUserId(uid);
	await deleteUserContactAvatars(uid);
};
