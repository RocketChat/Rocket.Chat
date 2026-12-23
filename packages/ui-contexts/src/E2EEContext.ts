import type { IMessage, IUploadWithUser } from '@rocket.chat/core-typings';
import type { E2EEState, E2EEUserAction, E2ERoomState } from '@rocket.chat/ddp-client/e2ee';
import { createContext } from 'react';

type Store<T> = {
	get(): T;
	subscribe(callback: () => void): () => void;
};

export type E2EERoom = {
	state: Store<E2ERoomState | undefined>;
	getKeyId(): string | undefined;
	hasKey(): boolean;
	resetKey(): Promise<{ e2eKey: string; e2eKeyId: string } | undefined>;
	decryptContent(content: NonNullable<IMessage['content']>): Promise<Pick<Partial<IMessage>, 'msg'>>;
};

export type E2EEContextValue = {
	state: Store<E2EEState>;
	getRoom(rid: string): Promise<E2EERoom | null>;
	decryptMessage(message: IMessage): Promise<IMessage>;
	decryptFile(file: IUploadWithUser): Promise<IUploadWithUser>;
	resolve(action: E2EEUserAction): void;
	changePassword(newPassword: string): Promise<void>;
};

export const E2EEContext = createContext<E2EEContextValue>({
	state: { get: () => 'NOT_STARTED', subscribe: () => () => undefined },
	getRoom: async () => null,
	decryptMessage: async (message) => message,
	decryptFile: async (file) => file,
	resolve: () => undefined,
	changePassword: async () => {
		throw new Error('changePassword not implemented');
	},
});
