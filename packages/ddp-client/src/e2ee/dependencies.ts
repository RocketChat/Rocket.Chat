import type { RestClientInterface } from '@rocket.chat/api-client';
import type { IE2EEMessage, IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';

import type { E2ELogger } from './logger';
import type { DecryptFailure } from './roomCipher';

/** A subscription together with the last message of its room, which the client shows in the room list. */
export type E2ESubscription = ISubscription & Pick<IRoom, 'lastMessage'>;

export type E2EStorageKey = 'publicKey' | 'privateKey' | 'randomPassword';

/**
 * Keeps the keys of the logged in user on the device. `privateKey` and `randomPassword` are secrets in clear text, so the
 * storage has to be private to the app.
 */
export type E2EStorage = {
	get(key: E2EStorageKey): Promise<string | null>;
	set(key: E2EStorageKey, value: string): Promise<void>;
	remove(key: E2EStorageKey): Promise<void>;
};

/** The rooms, subscriptions and messages that the client holds. A client without a store can use `E2EMemoryRecords`. */
export type E2ERecords = {
	getRoom(rid: IRoom['_id']): IRoom | undefined;
	filterRooms(predicate: (room: IRoom) => boolean): IRoom[];
	onRoomsChange(callback: () => void): () => void;
	getSubscription(rid: IRoom['_id']): E2ESubscription | undefined;
	filterSubscriptions(predicate: (subscription: E2ESubscription) => boolean): E2ESubscription[];
	/** Has to run also after a change of the room's `encrypted` or `e2eKeyId`. */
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
	/**
	 * Adds the quoted messages to a decrypted one. `depth` is how many levels of quotes to follow, by default as many as the
	 * client shows. The quoted messages can be encrypted too: `decrypt` reads them, with the depth left for their own quotes.
	 */
	resolveQuotes?(
		message: IE2EEMessage,
		options: { depth?: number; decrypt: (quoted: IMessage, depth: number) => Promise<IMessage> },
	): Promise<IE2EEMessage>;
	/** Defaults to no logs. */
	createLogger?(title: string): E2ELogger;
};
