import type { IUser } from '@rocket.chat/core-typings';
import { deleteUserContactAvatars } from '@rocket.chat/exchange';
import { Contacts, ExchangeContactSyncState } from '@rocket.chat/models';

export const deleteUserContacts = async (uid: IUser['_id']): Promise<void> => {
	await Contacts.deleteByUserId(uid);
	await ExchangeContactSyncState.deleteByUserId(uid);
	await deleteUserContactAvatars(uid);
};
