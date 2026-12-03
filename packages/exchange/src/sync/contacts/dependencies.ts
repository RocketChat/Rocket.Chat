import type { IContact, IUser } from '@rocket.chat/core-typings';

import { ExchangeError } from '../../errors';

export type ContactAvatarFile = {
	userId: IUser['_id'];
	contactId: IContact['_id'];
	type: string;
	size: number;
};

export type ContactAvatarStore = {
	insert(file: ContactAvatarFile, data: Buffer): Promise<unknown>;
	deleteById(fileId: string): Promise<unknown>;
	deleteFromStore(storeName: string, fileId: string): Promise<unknown>;
};

/** What the contact sync needs from the server it runs in. */
export type ContactSyncDependencies = {
	avatarStore: ContactAvatarStore;
};

let current: ContactSyncDependencies | undefined;

export const setContactSyncDependencies = (dependencies: ContactSyncDependencies): void => {
	current = dependencies;
};

const getDependencies = (): ContactSyncDependencies => {
	if (!current) {
		throw new ExchangeError('not-configured', 'The contact sync has not been given its dependencies');
	}

	return current;
};

export const getContactAvatarStore = (): ContactAvatarStore => getDependencies().avatarStore;
