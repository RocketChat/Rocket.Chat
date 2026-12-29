import type { AtLeast, IE2EEMessage, IMessage, IRoom } from '@rocket.chat/core-typings';

import type { E2ERoom } from './room';

type OutgoingMessage = AtLeast<IMessage, '_id' | 'rid' | 'msg'>;
type SendOptions = { mentionPattern?: string };

export type FileEncryption = Pick<E2ERoom, 'isReady' | 'shouldConvertSentMessages' | 'encryptMessageContent'>;

/** One way to encrypt the content of rooms. `E2ESession` is the one of Rocket.Chat's own formats. */
export type E2EEEngine = {
	encryptMessageToSend<T extends OutgoingMessage>(message: T, options?: SendOptions): Promise<T | IE2EEMessage>;
	decryptReceivedMessage(message: IMessage): Promise<IMessage>;
	getInstanceToSend(rid: IRoom['_id']): Promise<FileEncryption | null>;
};

export type E2EEEnginesOptions = {
	/** Takes the content of Rocket.Chat's own formats, and the rooms and messages that name no algorithm. */
	standard: E2EEEngine;
	/** The other engines, by the algorithm that they read and write. */
	others?: ReadonlyMap<string, E2EEEngine>;
	/** The algorithm that the room asks for, when it asks for one. */
	getRoomAlgorithm(rid: IRoom['_id']): string | undefined;
};

const STANDARD_ALGORITHMS: readonly string[] = ['rc.v1.aes-sha2', 'rc.v2.aes-sha2'];

export type E2EEEngines = E2EEEngine & {
	/** Whether this client can encrypt for the room, or the room takes unencrypted messages. */
	canSend(rid: IRoom['_id']): boolean;
	/** Whether a prepared message is fit for its room. The standard engine alone decides when its rooms take unencrypted messages. */
	accepts(message: Pick<IMessage, 'rid' | 'content'>): boolean;
};

/**
 * Picks the engine of a room to send, and of the content to receive. Nothing is sent to a room whose algorithm has no
 * engine, and a message that no engine reads stays as it came.
 */
export const createE2EEEngines = ({ standard, others, getRoomAlgorithm }: E2EEEnginesOptions): E2EEEngines => {
	const find = (algorithm: string | undefined): E2EEEngine | undefined =>
		algorithm === undefined || STANDARD_ALGORITHMS.includes(algorithm) ? standard : others?.get(algorithm);

	const withRoomEngine = async <T>(rid: IRoom['_id'], run: (engine: E2EEEngine) => Promise<T>): Promise<T> => {
		const algorithm = getRoomAlgorithm(rid);
		const engine = find(algorithm);
		if (!engine) {
			throw new Error('The encryption of the room is not supported');
		}

		const result = await run(engine);
		// The engine can wait for the room to load, and only then is its algorithm known.
		if (getRoomAlgorithm(rid) !== algorithm) {
			throw new Error('The encryption of the room changed');
		}
		return result;
	};

	return {
		canSend: (rid) => find(getRoomAlgorithm(rid)) !== undefined,
		accepts: ({ rid, content }) => {
			const algorithm = getRoomAlgorithm(rid);
			const engine = find(algorithm);
			return engine === standard || (engine !== undefined && content?.algorithm === algorithm);
		},
		encryptMessageToSend: (message, options) => withRoomEngine(message.rid, (engine) => engine.encryptMessageToSend(message, options)),
		getInstanceToSend: (rid) => withRoomEngine(rid, (engine) => engine.getInstanceToSend(rid)),
		decryptReceivedMessage: async (message) => find(message.content?.algorithm)?.decryptReceivedMessage(message) ?? message,
	};
};
