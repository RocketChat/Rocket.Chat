import type { IUploadWithUser } from '@rocket.chat/core-typings';
import type { E2EEUserAction, E2ERoom } from '@rocket.chat/ddp-client/e2ee';
import type { E2EEContextValue, E2EERoom } from '@rocket.chat/ui-contexts';
import { E2EEContext } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';

import { e2e, e2ePasswordPrompts } from '../lib/e2ee';
import { getDecryptedFileUrl } from '../lib/e2ee/getDecryptedFileUrl';

const rooms = new WeakMap<E2ERoom, E2EERoom>();

// The same room gives the same object, so a query that runs again does not make its readers subscribe again.
const toRoom = (e2eRoom: E2ERoom): E2EERoom => {
	const known = rooms.get(e2eRoom);
	if (known) {
		return known;
	}

	const room: E2EERoom = {
		state: {
			get: () => e2eRoom.getState(),
			subscribe: (callback) => e2eRoom.onStateChange(callback),
		},
		getKeyId: () => e2eRoom.keyID,
		hasKey: () => e2eRoom.hasSessionKey(),
		resetKey: async () => {
			const { e2eKey, e2eKeyId } = (await e2eRoom.resetRoomKey()) ?? {};
			return e2eKey && e2eKeyId ? { e2eKey, e2eKeyId } : undefined;
		},
		decryptContent: (content) => e2eRoom.decrypt(content),
	};
	rooms.set(e2eRoom, room);
	return room;
};

const decryptFile = async (file: IUploadWithUser): Promise<IUploadWithUser> => {
	if (!file.rid || !file.content || !(await e2e.canDecrypt(file.rid))) {
		return file;
	}

	const decrypted = await e2e.decryptFileContent(file);
	const { path, encryption, name, type } = decrypted;
	if (!path) {
		return decrypted;
	}

	return { ...decrypted, path: getDecryptedFileUrl(path, { encryption, name, type }) };
};

const userActions: Record<E2EEUserAction, () => void> = {
	'enter-password': () => e2ePasswordPrompts.openEnterPasswordModal(),
	'save-password': () => void e2ePasswordPrompts.openSavePasswordModal(),
};

const value: E2EEContextValue = {
	state: {
		get: () => e2e.getState(),
		subscribe: (callback) => e2e.on('E2E_STATE_CHANGED', callback),
	},
	getRoom: async (rid) => {
		const e2eRoom = await e2e.getInstanceByRoomId(rid);
		return e2eRoom && toRoom(e2eRoom);
	},
	decryptMessage: (message) => e2e.decryptMessage(message),
	decryptFile,
	resolve: (action) => userActions[action](),
	changePassword: (newPassword) => e2e.changePassword(newPassword),
};

export type E2EEProviderProps = {
	children?: ReactNode;
};

const E2EEProvider = ({ children }: E2EEProviderProps) => <E2EEContext.Provider value={value}>{children}</E2EEContext.Provider>;

export default E2EEProvider;
