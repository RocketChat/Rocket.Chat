import type { IMessage, IUploadWithUser } from '@rocket.chat/core-typings';
import { createContext } from 'react';

type Store<T> = {
	get(): T;
	subscribe(callback: () => void): () => void;
};

export type E2EEState = 'NOT_STARTED' | 'DISABLED' | 'LOADING_KEYS' | 'READY' | 'SAVE_PASSWORD' | 'ENTER_PASSWORD' | 'ERROR';

export type E2ERoomState =
	| 'NOT_STARTED'
	| 'DISABLED'
	| 'ESTABLISHING'
	| 'CREATING_KEYS'
	| 'WAITING_KEYS'
	| 'KEYS_RECEIVED'
	| 'READY'
	| 'ERROR';

export type E2EERoom = {
	state: Store<E2ERoomState | undefined>;
	/** Replaces the key of the room, or resolves to nothing when the user has no keys to do it with. */
	resetKey(): Promise<{ e2eKey: string; e2eKeyId: string } | undefined>;
	decryptContent(content: NonNullable<IMessage['content']>): Promise<Pick<Partial<IMessage>, 'msg'>>;
};

export type E2EEContextValue = {
	/** The keys of the user on this device. */
	state: Store<E2EEState>;
	/** The encryption of a room, or `null` while the room is not encrypted or the user has no encryption session. */
	getRoom(rid: string): Promise<E2EERoom | null>;
	/** The message as it reads once decrypted, or as it came when it is not encrypted or its room has no encryption. */
	decryptMessage(message: IMessage): Promise<IMessage>;
	/** The file with its name and a path that serves it decrypted, or as it came while the key of its room is missing. */
	decryptFile(file: IUploadWithUser): Promise<IUploadWithUser>;
	/** Asks the user for the password that opens their keys. */
	enterPassword(): void;
	/** Shows the user the generated password, to be saved. */
	savePassword(randomPassword: string): void;
	changePassword(newPassword: string): Promise<void>;
};

export const E2EEContext = createContext<E2EEContextValue>({
	state: { get: () => 'NOT_STARTED', subscribe: () => () => undefined },
	getRoom: async () => null,
	decryptMessage: async (message) => message,
	decryptFile: async (file) => file,
	enterPassword: () => undefined,
	savePassword: () => undefined,
	changePassword: async () => {
		throw new Error('changePassword not implemented');
	},
});
