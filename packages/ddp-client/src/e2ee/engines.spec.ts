import type { IMessage } from '@rocket.chat/core-typings';

import { createE2EEEngines, type E2EEEngine } from './engines';

const OTHER = 'm.megolm.v1.aes-sha2';

const createEngine = (name: string) =>
	({
		encryptMessageToSend: jest.fn(async (message) => ({ ...message, msg: `encrypted by ${name}` })),
		decryptReceivedMessage: jest.fn(async (message) => ({ ...message, msg: `decrypted by ${name}` })),
		getInstanceToSend: jest.fn(async () => null),
	}) satisfies E2EEEngine;

const message = { _id: 'message', rid: 'room', msg: 'secret' } as IMessage;
const received = (algorithm?: string) => ({ ...message, msg: '', ...(algorithm && { content: { algorithm } }) }) as IMessage;

const setup = (algorithm: string | undefined, { withOther = false } = {}) => {
	const standard = createEngine('standard');
	const other = createEngine('other');
	const getRoomAlgorithm = jest.fn((): string | undefined => algorithm);
	const engines = createE2EEEngines({ standard, getRoomAlgorithm, ...(withOther && { others: new Map([[OTHER, other]]) }) });
	return { engines, standard, other, getRoomAlgorithm };
};

describe('sending', () => {
	it.each([undefined, 'rc.v1.aes-sha2', 'rc.v2.aes-sha2'])('leaves a room of algorithm %s to the standard engine', async (algorithm) => {
		const { engines, standard } = setup(algorithm, { withOther: true });

		expect(engines.canSend('room')).toBe(true);
		await expect(engines.encryptMessageToSend(message, { mentionPattern: 'x' })).resolves.toMatchObject({ msg: 'encrypted by standard' });
		expect(standard.encryptMessageToSend).toHaveBeenCalledWith(message, { mentionPattern: 'x' });
	});

	it('uses the engine of the algorithm of the room', async () => {
		const { engines, standard, other } = setup(OTHER, { withOther: true });

		await expect(engines.encryptMessageToSend(message)).resolves.toMatchObject({ msg: 'encrypted by other' });
		await engines.getInstanceToSend('room');
		expect(other.getInstanceToSend).toHaveBeenCalledWith('room');
		expect(standard.getInstanceToSend).not.toHaveBeenCalled();
	});

	it('refuses messages and files for a room whose algorithm has no engine', async () => {
		const { engines, standard } = setup(OTHER);

		expect(engines.canSend('room')).toBe(false);
		await expect(engines.encryptMessageToSend(message)).rejects.toThrow('not supported');
		await expect(engines.getInstanceToSend('room')).rejects.toThrow('not supported');
		expect(standard.encryptMessageToSend).not.toHaveBeenCalled();
	});

	it('refuses what an engine prepared before the algorithm of the room was known', async () => {
		const { engines, getRoomAlgorithm } = setup(OTHER);
		getRoomAlgorithm.mockReturnValueOnce(undefined);

		await expect(engines.encryptMessageToSend(message)).rejects.toThrow('changed');
	});
});

describe('accepting a prepared message', () => {
	it('leaves the rooms of the standard engine to it', () => {
		expect(setup(undefined).engines.accepts(message)).toBe(true);
	});

	it('takes only content of the algorithm in the rooms of another engine', () => {
		const { engines } = setup(OTHER, { withOther: true });

		expect(engines.accepts(message)).toBe(false);
		expect(engines.accepts(received('rc.v2.aes-sha2'))).toBe(false);
		expect(engines.accepts(received(OTHER))).toBe(true);
	});

	it('takes nothing in a room whose algorithm has no engine', () => {
		expect(setup(OTHER).engines.accepts(received(OTHER))).toBe(false);
	});
});

describe('receiving', () => {
	it.each([undefined, 'rc.v1.aes-sha2', 'rc.v2.aes-sha2'])('reads content of algorithm %s with the standard engine', async (algorithm) => {
		const { engines } = setup(OTHER, { withOther: true });

		await expect(engines.decryptReceivedMessage(received(algorithm))).resolves.toMatchObject({ msg: 'decrypted by standard' });
	});

	it('reads the content of another algorithm with its engine', async () => {
		const { engines } = setup(undefined, { withOther: true });

		await expect(engines.decryptReceivedMessage(received(OTHER))).resolves.toMatchObject({ msg: 'decrypted by other' });
	});

	it('leaves a message that no engine reads as it came', async () => {
		const { engines } = setup(undefined);

		await expect(engines.decryptReceivedMessage(received(OTHER))).resolves.toEqual(received(OTHER));
	});
});
