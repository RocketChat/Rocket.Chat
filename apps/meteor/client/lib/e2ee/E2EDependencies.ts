import type { RestClientInterface } from '@rocket.chat/api-client';
import type { IE2EEMessage, IMessage, IRoom } from '@rocket.chat/core-typings';
import type { DecryptFailure } from '@rocket.chat/ddp-client/e2ee';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

export type E2EStorageKey = 'publicKey' | 'privateKey' | 'randomPassword';

/** Keeps the keys of the logged in user on the device. */
export type E2EStorage = {
	get(key: E2EStorageKey): Promise<string | null>;
	set(key: E2EStorageKey, value: string): Promise<void>;
	remove(key: E2EStorageKey): Promise<void>;
};

/** The rooms, subscriptions and messages that the client holds. */
export type E2ERecords = {
	getRoom(rid: IRoom['_id']): IRoom | undefined;
	filterRooms(predicate: (room: IRoom) => boolean): IRoom[];
	onRoomsChange(callback: () => void): () => void;
	getSubscription(rid: IRoom['_id']): SubscriptionWithRoom | undefined;
	filterSubscriptions(predicate: (subscription: SubscriptionWithRoom) => boolean): SubscriptionWithRoom[];
	onSubscriptionsChange(callback: () => void): () => void;
	/** `update` gets the last message now in the subscription, and returns it unchanged to keep it. */
	updateLastMessage(rid: IRoom['_id'], update: (current: IMessage) => IMessage): void;
	/** Replaces every encrypted message of the room that is not decrypted yet. */
	decryptPendingMessages(rid: IRoom['_id'], decrypt: (message: IE2EEMessage) => Promise<IMessage>): Promise<void>;
};

/** What a client provides for end-to-end encryption to work. */
export type E2EDependencies = {
	rest: Pick<RestClientInterface, 'get' | 'post'>;
	storage: E2EStorage;
	records: E2ERecords;
	/** Whether rooms of the type can be encrypted. */
	supportsRoomType(type: string): boolean;
	/** The text shown in place of content that could not be decrypted. */
	describeFailure(failure: DecryptFailure): string;
};
