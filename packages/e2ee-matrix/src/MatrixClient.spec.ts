import type { IRoom } from '@rocket.chat/core-typings';

import { connectMatrixHost, type MatrixHost } from './host.js';
import { captureMatrixLogin, resolveMatrixRoom, startMatrix } from './MatrixClient.js';
import type { MatrixMessage } from './MatrixFailures.js';
import { connectMatrixStorage, type MatrixLoginStorage } from './storage.js';

const mockStop = jest.fn();
const mockReceive = jest.fn(async (message: MatrixMessage) => ({ ...message, msg: 'opened' }));
const mockStart = jest.fn(() => ({ stop: mockStop, receive: mockReceive }));
const mockResolve = jest.fn();
const mockLogin = jest.fn(() => true);
const clearOutbox = jest.fn();
const mockPost = jest.fn();

jest.mock('./MatrixResume.js', () => ({ resolveLoginDevice: async () => 'DEVICE' }));
jest.mock('./MatrixEngine.js', () => ({
	startMatrix: mockStart,
	resolveMatrixRoom: mockResolve,
	captureMatrixLogin: () => mockLogin,
}));

const settle = () => new Promise((resolve) => setTimeout(resolve));

const encrypted = { _id: 'matrix', t: 'e2e', e2e: 'pending', content: { algorithm: 'm.megolm.v1.aes-sha2' } } as MatrixMessage;
let receive: (message: MatrixMessage) => Promise<MatrixMessage>;
let device: string | null;
let token: string | null;
let stored: MatrixMessage[];

beforeEach(() => {
	jest.clearAllMocks();
	mockPost.mockRejectedValue(new Error('unavailable'));
	device = null;
	token = 'login';
	stored = [];
	connectMatrixStorage({ get: () => device, getLiveLoginToken: () => token } as unknown as MatrixLoginStorage);
	connectMatrixHost({
		messages: { all: () => stored },
		rest: { post: mockPost },
		outbox: { clear: clearOutbox },
		onMessageReceived: (transform: typeof receive) => {
			receive = transform;
			return () => undefined;
		},
	} as unknown as MatrixHost);
});

describe('MatrixClient', () => {
	it('has no login to capture without a session', () => {
		expect(captureMatrixLogin()()).toBe(false);
	});

	it('captures the login of a session that is still loading, until that login changes', async () => {
		const stop = startMatrix(true);
		const login = captureMatrixLogin();
		expect(login()).toBe(true);
		token = 'replacement';
		expect(login()).toBe(false);
		token = 'login';
		await settle();
		stop();
	});

	it('never accepts a session that ended, even for a moment', async () => {
		const stop = startMatrix(true);
		await settle();
		mockLogin.mockReturnValue(false);
		expect(captureMatrixLogin()()).toBe(false);
		mockLogin.mockReturnValue(true);
		stop();
		expect(captureMatrixLogin()()).toBe(false);
	});

	it('does not reach the engine for a room that is not a Matrix room', async () => {
		await expect(resolveMatrixRoom({ _id: 'GENERAL', t: 'c' } as IRoom)).resolves.toBeUndefined();
		expect(mockResolve).not.toHaveBeenCalled();
	});

	it('does not start a session that was stopped while the engine was loading', async () => {
		startMatrix(true)();
		await settle();
		expect(mockStart).not.toHaveBeenCalled();
	});

	it('starts the session before an operation requested right after it', async () => {
		const order: string[] = [];
		mockStart.mockImplementationOnce(() => {
			order.push('start');
			return { stop: mockStop, receive: mockReceive };
		});
		mockResolve.mockImplementationOnce(() => order.push('resolve'));

		const stop = startMatrix(true);
		await resolveMatrixRoom({ _id: 'dm', t: 'd', federated: true } as IRoom);
		expect(order).toEqual(['start', 'resolve']);

		stop();
		expect(mockStop).toHaveBeenCalledTimes(1);
	});

	it('waits for the first Matrix message when the login does not use Matrix', async () => {
		const stop = startMatrix(false);
		const plain = { _id: 'plain', msg: 'hi' } as MatrixMessage;
		await expect(receive(plain)).resolves.toBe(plain);
		await settle();
		expect(mockStart).not.toHaveBeenCalled();

		await expect(receive(encrypted)).resolves.toMatchObject({ msg: 'opened' });
		expect(mockStart).toHaveBeenCalledTimes(1);
		stop();
	});

	it.each([
		[
			'the login has a device',
			() => {
				device = 'device';
			},
		],
		['a Matrix message is already on screen', () => stored.push(encrypted)],
	])('starts right away when %s', async (_, arrange) => {
		arrange();
		const stop = startMatrix(false);
		await settle();
		expect(mockStart).toHaveBeenCalledTimes(1);
		stop();
	});

	it('starts a waiting session for the first operation', async () => {
		const stop = startMatrix(false);
		await resolveMatrixRoom({ _id: 'dm', t: 'd', federated: true } as IRoom);
		expect(mockStart).toHaveBeenCalledTimes(1);
		stop();
	});

	it('rejects an operation whose login was replaced while the engine was loading', async () => {
		const stop = startMatrix(true);
		const operation = resolveMatrixRoom({ _id: 'dm', t: 'd', federated: true } as IRoom);
		stop();
		token = 'other';
		const stopOther = startMatrix(true);
		await expect(operation).rejects.toThrow('Matrix session ended');
		expect(mockResolve).not.toHaveBeenCalled();
		stopOther();
	});

	it('does not start for a token that changed while the engine was loading', async () => {
		const stop = startMatrix(true);
		const login = captureMatrixLogin();
		token = 'other';
		await settle();
		expect(mockStart).not.toHaveBeenCalled();
		expect(login()).toBe(false);
		token = 'login';
		expect(login()).toBe(false);
		stop();
	});

	it('hands a waiting message to the session that replaced its own for the same login', async () => {
		const stop = startMatrix(false);
		const waiting = receive(encrypted);
		stop();
		const stopNext = startMatrix(true);
		await expect(waiting).resolves.toMatchObject({ msg: 'opened' });
		stopNext();
	});

	it('returns a waiting message unread when another login takes over', async () => {
		const stop = startMatrix(false);
		const waiting = receive(encrypted);
		stop();
		token = 'other';
		const stopNext = startMatrix(true);
		await expect(waiting).resolves.toBe(encrypted);
		expect(mockReceive).not.toHaveBeenCalled();
		stopNext();
	});

	it('clears the text queued before the engine was loaded when the login ends', () => {
		startMatrix(true)();
		expect(clearOutbox).toHaveBeenCalledTimes(1);
	});
});

describe('MatrixClient when the engine cannot be loaded', () => {
	const loadFailing = async () => {
		let failures = 1;
		jest.resetModules();
		jest.doMock('./MatrixEngine.js', () => {
			if (failures-- > 0) throw new Error('unreachable');
			return { startMatrix: mockStart, resolveMatrixRoom: mockResolve, captureMatrixLogin: () => mockLogin };
		});
		const [client, hostPort, storagePort, wake] = await Promise.all([
			import('./MatrixClient.js'),
			import('./host.js'),
			import('./storage.js'),
			import('./MatrixWake.js'),
		]);
		storagePort.connectMatrixStorage({ get: () => device, getLiveLoginToken: () => token } as unknown as MatrixLoginStorage);
		hostPort.connectMatrixHost({
			messages: { all: () => stored },
			outbox: { clear: clearOutbox },
			rest: { post: mockPost },
			onMessageReceived: () => () => undefined,
		} as unknown as MatrixHost);
		return { client, wake };
	};

	beforeEach(() => {
		jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	describe('in a private federated room', () => {
		const room = { _id: 'dm', t: 'd', federated: true, federation: { mrid: '!dm:here' } } as IRoom;
		const answer = { userId: '@me:here', roomId: '!dm:here', peers: ['@me:here', '@you:there'], encryption: null };

		it('still knows a room the server confirms has no encryption', async () => {
			mockPost.mockResolvedValue({ result: answer });
			const { client } = await loadFailing();
			const stop = client.startMatrix(false);
			await expect(client.resolveMatrixRoom(room)).resolves.toBeUndefined();
			expect(mockResolve).not.toHaveBeenCalled();
			stop();
		});

		it.each([
			['is encrypted', { ...answer, encryption: { algorithm: 'm.megolm.v1.aes-sha2' } }],
			['is another room', { ...answer, roomId: '!other:here' }],
			['no longer has this person', { ...answer, peers: ['@you:there'] }],
			['is not described', { ...answer, encryption: undefined }],
		])('refuses the operation when the room %s', async (_, result) => {
			mockPost.mockResolvedValue({ result });
			const { client } = await loadFailing();
			const stop = client.startMatrix(false);
			await expect(client.resolveMatrixRoom(room)).rejects.toThrow('unreachable');
			stop();
		});

		it('never asks about a room already known to be encrypted', async () => {
			const { client } = await loadFailing();
			const stop = client.startMatrix(false);
			const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
			await expect(client.resolveMatrixRoom({ ...room, federation: { ...room.federation, encryption } } as IRoom)).rejects.toThrow(
				'unreachable',
			);
			expect(mockPost).not.toHaveBeenCalled();
			stop();
		});
	});

	it.each([
		['the network returns', () => window.dispatchEvent(new Event('online'))],
		['the tab is shown', () => document.dispatchEvent(new Event('visibilitychange'))],
		['the connection is restored', (wake: { reconnectMatrix: () => void }) => wake.reconnectMatrix()],
	])('tries again once when %s', async (_, signal) => {
		const { client, wake } = await loadFailing();
		const stop = client.startMatrix(true);
		await settle();
		expect(mockStart).not.toHaveBeenCalled();
		signal(wake);
		signal(wake);
		await settle();
		expect(mockStart).toHaveBeenCalledTimes(1);
		stop();
	});

	it('refuses the operation, and forgets the queued text and the retry when the login ends', async () => {
		const { client } = await loadFailing();
		const stop = client.startMatrix(true);
		await expect(client.resolveMatrixRoom({ _id: 'dm', t: 'd', federated: true } as IRoom)).rejects.toThrow('unreachable');
		stop();
		expect(clearOutbox).toHaveBeenCalledTimes(1);
		window.dispatchEvent(new Event('online'));
		await settle();
		expect(mockStart).not.toHaveBeenCalled();
	});
});
