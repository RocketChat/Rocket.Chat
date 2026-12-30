import { createHash } from 'node:crypto';

import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { startMatrix } from '@rocket.chat/e2ee-matrix/MatrixClient';

import '../../e2ee/matrixHost';
import { MatrixDevice, MatrixIdentityChangedError } from '@rocket.chat/e2ee-matrix/MatrixDevice';
import * as MatrixMedia from '@rocket.chat/e2ee-matrix/MatrixMedia';
import type { MatrixMediaContent } from '@rocket.chat/e2ee-matrix/MatrixMediaContent';
import { deleteOutbox, hasOutbox, readOutbox, saveOutbox } from '@rocket.chat/e2ee-matrix/MatrixOutboxJournal';
import { act, renderHook, waitFor } from '@testing-library/react';

import { createFakeMessage, createFakeRoom } from '../../../../tests/mocks/data';
import { Messages, Rooms } from '../../../stores';
import { CurrentEditingMessage } from '../../CurrentEditingMessage';
import { limitQuoteChain } from '../../limitQuoteChain';
import { onClientMessageReceived } from '../../onClientMessageReceived';
import { queryClient } from '../../queryClient';
import { roomsQueryKeys } from '../../queryKeys';
import { sdk } from '../../SDKClient';
import { settings } from '../../settings';
import { dispatchToastMessage } from '../../toast';
import { getUser, getUserId } from '../../user';
import type { ChatAPI } from '../ChatAPI';
import { confirmMatrixEcho, useMatrixOutbox } from '../matrixOutbox';
import { getMatrixNotice, useMatrixSendWait, visibleMatrixRevision } from '../matrixSendWait';
import { processMessageEditing } from './processMessageEditing';
import { processMessageUploads } from './processMessageUploads';
import { processSetReaction } from './processSetReaction';
import { processSlashCommand } from './processSlashCommand';
import { processTooLongMessage } from './processTooLongMessage';
import { sendMatrixDraft } from './sendMatrixDraft';
import { sendMessage } from './sendMessage';

jest.mock('../../../../lib/i18n', () => ({ t: (key: string) => key }));
jest.mock('../../../views/room/MessageList/providers/messageHighlightSubscription', () => ({ clearHighlightMessage: jest.fn() }));
jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn(), get: jest.fn() } } }));
jest.mock('@rocket.chat/e2ee-matrix/MatrixMedia', () => {
	const media = jest.requireActual<typeof MatrixMedia>('@rocket.chat/e2ee-matrix/MatrixMedia');
	return { ...media, prepareMatrixMedia: jest.fn(media.prepareMatrixMedia) };
});
jest.mock('@rocket.chat/e2ee-matrix/MatrixOutboxJournal', () => ({
	saveOutbox: jest.fn(async () => undefined),
	hasOutbox: jest.fn(async () => true),
	readOutbox: jest.fn(async () => []),
	deleteOutbox: jest.fn(async () => undefined),
}));
jest.mock('@rocket.chat/e2ee-matrix/MatrixOwner', () => ({
	MatrixOwner: class {
		private device?: Promise<MatrixDevice>;

		private context?: { userId: string; rid?: string };

		constructor(
			private readonly id: string,
			private readonly open: (
				context: { userId: string; deviceId: string },
				current: () => { userId: string; rid?: string } | undefined,
			) => Promise<MatrixDevice>,
		) {}

		async run<T>(context: { userId: string; rid?: string }, operation: (device: MatrixDevice) => Promise<T>) {
			this.context = context;
			this.device ??= this.open({ userId: context.userId, deviceId: this.id }, () => this.context);
			return operation(await this.device);
		}

		async close() {
			await (await this.device)?.close();
		}
	},
}));
jest.mock('../../onClientMessageReceived', () => ({ onClientMessageReceived: Object.assign(jest.fn(), { use: () => jest.fn() }) }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../user', () => ({ getUser: jest.fn(), getUserId: jest.fn() }));
jest.mock('../../settings', () => ({ settings: { peek: jest.fn() } }));
jest.mock('../../utils/threadMessageUtils', () => ({ upsertThreadMessageInCache: jest.fn() }));
jest.mock('../../../stores', () => ({
	Messages: {
		state: { get: jest.fn(), store: jest.fn(), update: jest.fn(), some: jest.fn(() => false) },
		useStore: { subscribe: jest.fn(() => jest.fn()) },
	},
	Rooms: { state: { get: jest.fn() }, useStore: { subscribe: jest.fn(() => jest.fn()) } },
}));
jest.mock('../../../stores/Rooms', () => ({ Rooms: jest.requireMock('../../../stores').Rooms }));
jest.mock('./afterSendMessageCallback', () => ({ afterSendMessageCallback: jest.fn() }));
jest.mock('./processMessageEditing', () => ({ processMessageEditing: jest.fn() }));
jest.mock('./processMessageUploads', () => ({ processMessageUploads: jest.fn() }));
jest.mock('./processSetReaction', () => ({ processSetReaction: jest.fn() }));
jest.mock('./processSlashCommand', () => ({ processSlashCommand: jest.fn() }));
jest.mock('./processTooLongMessage', () => ({ processTooLongMessage: jest.fn() }));

const delivery = { submitDraft: sendMatrixDraft, assertCanSend: jest.fn(), prepare: jest.fn(), send: jest.fn() };
const mockedPost = jest.mocked(sdk.rest.post);
const mockedOnClientMessageReceived = jest.mocked(onClientMessageReceived);
const mockedDispatchToastMessage = jest.mocked(dispatchToastMessage);
const mockedGetUser = jest.mocked(getUser);
const mockedGetUserId = jest.mocked(getUserId);
const mockedStoreMessage = jest.mocked(Messages.state.store);
const mockedGetMessage = jest.mocked(Messages.state.get);
const mockedGetRoom = jest.mocked(Rooms.state.get);
const mockedProcessSetReaction = jest.mocked(processSetReaction);
const mockedProcessTooLongMessage = jest.mocked(processTooLongMessage);
const mockedProcessSlashCommand = jest.mocked(processSlashCommand);
const mockedProcessMessageUploads = jest.mocked(processMessageUploads);
const mockedProcessMessageEditing = jest.mocked(processMessageEditing);

const createChat = () => {
	const clear = jest.fn();

	const subscribe = () => jest.fn();
	const chat = {
		subscribeToComposer: subscribe,
		composer: {
			clear,
			composerRef: { current: document.createElement('textarea') },
			editing: { subscribe },
			dismissAllQuotedMessages: jest.fn(),
			uploads: { get: () => [], subscribe },
			quotedMessages: { get: () => [], subscribe },
		},
		delivery,
		currentEditingMessage: { getMID: () => undefined },
		readStateManager: { clearUnreadMark: jest.fn() },
		data: {
			isSubscribedToRoom: jest.fn().mockResolvedValue(true),
			joinRoom: jest.fn(),
			getRoom: jest.fn().mockResolvedValue(createFakeRoom()),
			composeMessage: jest.fn().mockResolvedValue(createFakeMessage({ msg: 'hello' })),
			findMessageByID: jest.fn(),
		},
	} as unknown as ChatAPI;

	return { chat, clear };
};

beforeEach(() => {
	mockedProcessSetReaction.mockResolvedValue(false);
	mockedProcessTooLongMessage.mockResolvedValue(false);
	mockedProcessSlashCommand.mockResolvedValue(false);
	mockedProcessMessageUploads.mockResolvedValue(false);
	mockedProcessMessageEditing.mockResolvedValue(false);
	delivery.prepare.mockImplementation(async (message) => message);
	mockedOnClientMessageReceived.mockImplementation(async (message) => message);
	mockedGetUserId.mockReturnValue('john.doe');
	mockedGetUser.mockReturnValue({ _id: 'john.doe', username: 'john.doe', name: 'John Doe' } as IUser);
	mockedGetMessage.mockReturnValue(undefined);
	mockedGetRoom.mockReturnValue(undefined);
});

afterEach(() => {
	jest.clearAllMocks();
});

// The realtime composer relies on the flows owning the clear: it reads the text and hands it to
// `onSend` without emptying the box itself, so a send that fails before committing must leave the
// composer untouched for the user to retry.
describe('sendMessage', () => {
	it('should clear the composer once the message is committed, before the optimistic insert and the request', async () => {
		const { chat, clear } = createChat();

		await sendMessage(chat, { text: 'hello' });

		expect(mockedDispatchToastMessage).not.toHaveBeenCalled();
		expect(clear).toHaveBeenCalledTimes(1);

		const [clearOrder] = clear.mock.invocationCallOrder;
		const [optimisticOrder] = mockedStoreMessage.mock.invocationCallOrder;
		const [postOrder] = delivery.send.mock.invocationCallOrder;

		expect(clearOrder).toBeLessThan(optimisticOrder);
		expect(optimisticOrder).toBeLessThan(postOrder);
	});

	it('should clear the composer on the upload path', async () => {
		const { chat, clear } = createChat();
		mockedProcessMessageUploads.mockResolvedValue(true);

		await sendMessage(chat, { text: 'hello' });

		expect(clear).toHaveBeenCalledTimes(1);
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should leave the composer intact when the flow fails before committing', async () => {
		const { chat, clear } = createChat();
		delivery.prepare.mockRejectedValue(new Error('encryption failed'));

		await sendMessage(chat, { text: 'hello' });

		expect(clear).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
	});

	it('should send nothing, not even a command or a long text, to a room whose encryption is not supported', async () => {
		const { chat, clear } = createChat();
		delivery.assertCanSend.mockImplementationOnce(() => {
			throw new Error('unsupported');
		});

		await sendMessage(chat, { text: '/shrug hello', isSlashCommandAllowed: true });

		expect(mockedProcessSlashCommand).not.toHaveBeenCalled();
		expect(mockedProcessTooLongMessage).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
	});

	it('should treat an edit emptied of its text as emptied, whatever uploads wait in the composer', async () => {
		const original = createFakeMessage({ msg: 'hello' });
		const processEditing = jest.fn().mockResolvedValue(true);
		const chat = {
			composer: { uploads: { get: () => [{ id: 'file-1' }] } },
			currentEditingMessage: { getMID: () => original._id, stop: jest.fn() },
			readStateManager: { clearUnreadMark: jest.fn() },
			data: {
				isSubscribedToRoom: jest.fn().mockResolvedValue(true),
				getRoom: jest.fn().mockResolvedValue(createFakeRoom()),
				composeMessage: jest.fn(),
				findMessageByID: jest.fn().mockResolvedValue(original),
			},
			delivery,
			flows: { processMessageEditing: processEditing },
		} as unknown as ChatAPI;

		await sendMessage(chat, { text: '' });

		expect(chat.data.composeMessage).not.toHaveBeenCalled();
		expect(processEditing).toHaveBeenCalledWith({ ...original, msg: '' }, undefined);
	});

	it('should leave the composer to the sub-flow that owns it', async () => {
		const { chat, clear } = createChat();
		mockedProcessSlashCommand.mockResolvedValue(true);

		await sendMessage(chat, { text: '/help', isSlashCommandAllowed: true });

		expect(clear).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
	});
});

describe.each(['d', 'p'] as const)('Matrix %s send boundary', (type) => {
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' } as const;
	const rid = type === 'd' ? 'dm' : 'channel';
	const roomId = `!${rid}:hs1`;
	const peers = ['@admin:rc1', '@alice:hs1', ...(type === 'p' ? ['@bob:hs1'] : [])];
	const info = {
		userId: peers[0],
		roomId,
		peers,
		encryption,
		deviceRevision: 'd'.repeat(64),
		audience: '1'.repeat(64),
		...(type === 'p' && { membership: 'a'.repeat(64) }),
	};
	const login = 'disposable-test-session';
	const tokenHash = createHash('sha256').update(login).digest('base64');
	const deviceId = `RC${createHash('sha256').update(`matrix-device:${tokenHash}`).digest('hex').slice(0, 32)}`;

	const setup = (marker = true) => {
		const { chat, clear } = createChat();
		const room = createFakeRoom({
			_id: rid,
			t: type,
			federated: true,
			federation: { version: 1, mrid: roomId, origin: 'hs1', ...(marker && { encryption }) },
		} as Partial<IRoom>);
		jest.mocked(chat.data.getRoom).mockResolvedValue(room);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (msg) => createFakeMessage({ rid: room._id, msg }));
		mockedGetRoom.mockReturnValue(room);
		return { chat, clear };
	};

	beforeEach(() => {
		localStorage.setItem('Meteor.loginToken', login);
		localStorage.setItem('Meteor.userId', 'john.doe');
		jest.mocked(settings.peek).mockImplementation((id) => (id === 'FileUpload_MaxFileSize' ? -1 : undefined));
		Object.defineProperty(navigator, 'locks', {
			configurable: true,
			value: { request: (_: string, run: () => Promise<unknown>) => run() },
		});
	});

	afterEach(() => {
		localStorage.removeItem(`rc-matrix:encrypted-room:${rid}`);
		localStorage.removeItem('Meteor.loginToken');
		localStorage.removeItem('Meteor.userId');
		localStorage.removeItem('rc-matrix:last-device');
		Reflect.deleteProperty(navigator, 'locks');
		mockedPost.mockReset();
	});

	it.each([
		[new MatrixIdentityChangedError(), 'Federation_Matrix_Identity_changed_send'],
		[new Error('Matrix device identity changed'), 'Federation_Matrix_Identity_changed_send'],
		[new Error('Unaccepted Matrix signing identity'), 'Federation_Matrix_Identity_changed_send'],
		[new Error('Matrix device is not signed by its owner'), 'Federation_Matrix_Device_unsigned'],
		[new Error('Matrix device pending or unavailable'), 'Federation_Matrix_Key_recovery'],
		[new Error('Unsupported Matrix attachment'), 'Federation_Matrix_Media_unsupported'],
		[new Error('sensitive server payload'), 'Federation_Matrix_Send_failed'],
		[{ error: 'sensitive server payload' }, 'Federation_Matrix_Send_failed'],
	])('keeps the draft and gives safe guidance for %p', async (failure, label) => {
		const { chat, clear } = setup();
		const encrypt = jest.fn().mockRejectedValue(failure);
		const open = jest.spyOn(MatrixDevice, 'open').mockResolvedValue({ encrypt, close: jest.fn() } as unknown as MatrixDevice);
		const stop = startMatrix();
		try {
			mockedPost.mockResolvedValueOnce({ success: true, result: info } as never);
			expect(await sendMessage(chat, { text: 'private' })).toBe(false);
			expect(clear).not.toHaveBeenCalled();
			expect(mockedPost).toHaveBeenCalledTimes(1);
			expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: label });
		} finally {
			stop();
			open.mockRestore();
		}
	});

	it('shows the signed-device action if preflight refuses an unsigned sibling before composing', async () => {
		const { chat, clear } = setup();
		mockedPost.mockRejectedValueOnce({ errorType: 'error-matrix-unsigned-device', error: 'private peer and device' });
		expect(await sendMessage(chat, { text: 'private' })).toBe(false);
		expect(mockedDispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Device_unsigned' });
		expect(mockedPost.mock.calls).toEqual([['/v1/federation.e2ee', { rid, deviceId, op: 'info', body: {} }]]);
		expect(chat.data.composeMessage).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
	});

	it('distinguishes a pending login from a room denial without sending or showing server text', async () => {
		const { chat, clear } = setup();
		const stop = startMatrix();
		try {
			for (const [status, label] of [
				['pending', 'Federation_Matrix_Key_recovery'],
				['active', 'Federation_Matrix_Send_failed'],
			]) {
				mockedPost
					.mockRejectedValueOnce({ errorType: 'error-forbidden', error: 'private server text' })
					.mockResolvedValueOnce({ success: true, result: { status, userId: info.userId } } as never);
				expect(await sendMessage(chat, { text: 'private' })).toBe(false);
				expect(mockedDispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: label });
			}
			expect(chat.data.composeMessage).not.toHaveBeenCalled();
			expect(clear).not.toHaveBeenCalled();
		} finally {
			stop();
		}
	});

	it('re-encrypts for the latest devices and membership on retry without clearing a rejected draft', async () => {
		const { chat, clear } = setup(false);
		const content = { ...encryption, session_id: 'session', ciphertext: 'encrypted' };
		const encrypt = jest.fn().mockResolvedValue(content);
		const open = jest.spyOn(MatrixDevice, 'open').mockResolvedValue({ encrypt, close: jest.fn() } as unknown as MatrixDevice);
		const stop = startMatrix();
		try {
			const next = {
				...info,
				deviceRevision: 'e'.repeat(64),
				audience: '2'.repeat(64),
				...(type === 'p' && { peers: peers.slice(0, 2), membership: 'b'.repeat(64) }),
			};
			mockedPost
				.mockResolvedValueOnce({ success: true, result: info } as never)
				.mockRejectedValueOnce({ success: false, errorType: 'error-not-allowed', error: 'state changed' })
				.mockResolvedValueOnce({ success: true, result: next } as never)
				.mockResolvedValueOnce({ success: true } as never);
			const draft = { text: 'private', previewUrls: ['https://private.invalid'] };
			expect(await sendMessage(chat, draft)).toBe(false);
			expect(clear).not.toHaveBeenCalled();
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(clear).toHaveBeenCalledTimes(1);
			expect(delivery.prepare).not.toHaveBeenCalled();
			expect(mockedStoreMessage).not.toHaveBeenCalled();
			expect(mockedPost.mock.calls).toEqual(
				[info, next].flatMap(({ membership, deviceRevision, audience }) => [
					['/v1/federation.e2ee', { rid, deviceId, op: 'info', body: {} }],
					[
						'/v1/chat.sendMessage',
						{
							message: { _id: expect.any(String), rid, t: 'e2e', e2e: 'pending', content },
							matrixDeviceRevision: deviceRevision,
							matrixAudience: audience,
							...(membership && { matrixMembership: membership }),
						},
					],
				]),
			);
			expect(encrypt.mock.calls).toEqual(
				[info, next].map(({ peers, membership, audience }) => [roomId, peers, draft.text, encryption, membership, audience]),
			);
		} finally {
			stop();
			open.mockRestore();
		}
	});

	const requests = () => {
		const calls: readonly [string, ...unknown[]][] = mockedPost.mock.calls;
		return calls.filter(([path]) => path === '/v1/chat.sendMessage').map(([, body]) => body);
	};

	const inputFor = (chat: ChatAPI) => {
		if (!chat.composer) throw new Error('Expected composer');
		return chat.composer;
	};

	const unavailable = { errorType: 'error-matrix-directory-unavailable', error: 'Matrix device directory temporarily unavailable' };
	const fenced = { ...unavailable, matrixAudience: info.audience };

	describe('interactive encrypted text', () => {
		const sealed = { ...encryption, session_id: 'session', ciphertext: 'sealed' };
		const encrypt = jest.fn();
		let stop: () => void;
		const enter = (chat: ChatAPI, text: string) => {
			Object.assign(inputFor(chat), { text });
			return sendMessage(chat, { text, fromComposer: true });
		};
		const setupInput = () => {
			const { chat, clear } = setup();
			clear.mockImplementation(() => Object.assign(inputFor(chat), { text: '' }));
			return { chat, clear };
		};
		const tick = () => jest.advanceTimersByTimeAsync(1);
		const pauseInfo = () => {
			const gate = Promise.withResolvers<never>();
			let first = true;
			mockedPost.mockImplementation(async (path: string, body?: { op?: string; rid?: string }) => {
				if (body?.op === 'info' && body.rid === rid && first) {
					first = false;
					return gate.promise;
				}
				return (path === '/v1/federation.e2ee' ? { result: info } : { success: true }) as never;
			});
			return gate;
		};
		beforeEach(() => {
			jest.useFakeTimers();
			jest.spyOn(crypto.subtle, 'digest').mockImplementation(
				async (_, bytes) =>
					createHash('sha256')
						.update(bytes as Uint8Array)
						.digest().buffer as ArrayBuffer,
			);
			encrypt.mockResolvedValue(sealed);
			jest.spyOn(MatrixDevice, 'open').mockResolvedValue({ encrypt, close: jest.fn() } as unknown as MatrixDevice);
			mockedPost.mockImplementation(
				async (path: string) => (path === '/v1/federation.e2ee' ? { result: info } : { success: true }) as never,
			);
			stop = startMatrix();
		});
		afterEach(() => {
			stop();
			jest.restoreAllMocks();
			jest.useRealTimers();
		});

		it.each(['changed', 'same', 'unavailable'])(
			'explains a denied post before Retry only with confirmed recipient changes: %s',
			async (state) => {
				const { chat } = setupInput();
				const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
				mockedPost.mockResolvedValueOnce({ result: info } as never).mockRejectedValueOnce({ errorType: 'error-forbidden' });
				if (state === 'unavailable') mockedPost.mockRejectedValueOnce(unavailable);
				else mockedPost.mockResolvedValueOnce({ result: state === 'changed' ? { ...info, audience: '2'.repeat(64) } : info } as never);
				await act(async () => {
					await enter(chat, 'sealed before the roster changed');
					await jest.advanceTimersByTimeAsync(2000);
				});
				const error = state === 'changed' ? 'Federation_Matrix_Outbox_sealed_recipients' : 'Federation_Matrix_Send_failed';
				expect(result.current).toMatchObject([{ status: 'failed', error }]);
				expect(requests()).toHaveLength(1);
				expect(encrypt).toHaveBeenCalledTimes(1);
				unmount();
			},
		);

		it('frees the input before preflight, keeps both submissions in order and never clears the next draft', async () => {
			const { chat, clear } = setupInput();
			const gate = pauseInfo();
			const first = enter(chat, 'first');
			await tick();
			expect(chat.composer?.text).toBe('');
			expect(await first).toBe(true);
			expect(await enter(chat, 'second')).toBe(true);
			Object.assign(inputFor(chat), { text: 'still typing' });
			await tick();
			expect(requests()).toHaveLength(0);
			gate.resolve({ result: info } as never);
			await tick();
			expect(encrypt.mock.calls.map((args) => args[2])).toEqual(['first', 'second']);
			expect(clear).toHaveBeenCalledTimes(2);
			expect(chat.composer?.text).toBe('still typing');
			expect(requests()).toHaveLength(2);
			expect(JSON.stringify(requests())).not.toMatch(/first|second|typing/);
			expect(mockedStoreMessage).not.toHaveBeenCalled();
		});

		it('does not send an accepted queue entry in a different login', async () => {
			const { chat } = setupInput();
			const gate = pauseInfo();
			const sent = enter(chat, 'first');
			await tick();
			expect(chat.composer?.text).toBe('');
			stop();
			stop = startMatrix();
			gate.resolve({ result: info } as never);
			await tick();
			expect(await sent).toBe(true);
			expect(requests()).toHaveLength(0);
		});

		it('discards an overlapping submit of the same draft but accepts the next explicit Enter', async () => {
			const { chat } = setupInput();
			const gate = pauseInfo();
			const first = enter(chat, 'repeat');
			const duplicate = sendMessage(chat, { text: 'repeat', fromComposer: true });
			expect(await Promise.all([first, duplicate])).toEqual([true, false]);
			expect(await enter(chat, 'repeat')).toBe(true);
			gate.resolve({ result: info } as never);
			await tick();
			expect(requests()).toHaveLength(2);
		});

		it('refuses a downgrade after submission and leaves the next draft intact', async () => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			const gate = pauseInfo();
			await act(async () => {
				await enter(chat, 'private');
				await tick();
				Object.assign(inputFor(chat), { text: 'new draft' });
				gate.resolve({ result: { ...info, encryption: null } } as never);
				await tick();
			});
			expect(result.current).toMatchObject([{ status: 'failed', text: 'private' }]);
			expect(requests()).toHaveLength(0);
			expect(delivery.prepare).not.toHaveBeenCalled();
			expect(chat.composer?.text).toBe('new draft');
			unmount();
		});

		const denyRoomKey = (op: 'query' | 'claim' | 'send') => {
			jest.mocked(MatrixDevice.open).mockImplementationOnce(
				async (_, __, request) =>
					({
						encrypt: encrypt.mockImplementationOnce(() => {
							if (op === 'query') return request('query', { device_keys: { [peers[1]]: [] } });
							if (op === 'claim') return request('claim', { one_time_keys: { [peers[1]]: { B: 'signed_curve25519' } } });
							return request('send', { type: 'm.room.encrypted', txnId: 'share', messages: {} });
						}),
						close: jest.fn(),
					}) as unknown as MatrixDevice,
			);
			mockedPost.mockResolvedValueOnce({ result: info } as never).mockRejectedValueOnce({ errorType: 'error-forbidden' });
		};

		it.each(['query', 'claim', 'send'] as const)(
			'explains changed recipients after a denied %s and waits for explicit Retry',
			async (op) => {
				const { chat } = setupInput();
				const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
				denyRoomKey(op);
				const fresh = { ...info, audience: '2'.repeat(64), deviceRevision: 'e'.repeat(64) };
				mockedPost.mockResolvedValueOnce({ result: fresh } as never);
				await act(async () => {
					await enter(chat, 'review first');
					await jest.advanceTimersByTimeAsync(65_000);
				});
				expect(result.current).toMatchObject([{ status: 'failed', text: 'review first', error: 'Federation_Matrix_Outbox_recipients' }]);
				expect(mockedPost.mock.calls[2][1]).toMatchObject({ op: 'info', rid, deviceId });
				expect(requests()).toHaveLength(0);
				expect(saveOutbox).not.toHaveBeenCalled();
				const [{ id, retry }] = result.current;
				const reviewed = { ...fresh, audience: '3'.repeat(64) };
				mockedPost.mockResolvedValueOnce({ result: reviewed } as never);
				await act(async () => {
					retry();
					await tick();
				});
				expect(requests()).toMatchObject([{ matrixAudience: reviewed.audience, message: { _id: id } }]);
				unmount();
			},
		);

		it.each(['unchanged', 'another user', 'invalid', 'denied', 'outage'])(
			'does not infer changed recipients from a denial when fresh info is %s',
			async (outcome) => {
				const { chat } = setupInput();
				const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
				denyRoomKey('send');
				if (outcome === 'outage') mockedPost.mockRejectedValueOnce({ ...fenced, matrixAudience: '2'.repeat(64) });
				if (outcome === 'denied')
					mockedPost
						.mockRejectedValueOnce({ errorType: 'error-forbidden' })
						.mockResolvedValueOnce({ result: { status: 'active', userId: info.userId } } as never);
				if (outcome === 'invalid') mockedPost.mockResolvedValueOnce({ result: { ...info, audience: 'invalid' } } as never);
				if (outcome === 'another user')
					mockedPost.mockResolvedValueOnce({ result: { ...info, userId: peers[1], audience: '2'.repeat(64) } } as never);
				await act(async () => {
					await enter(chat, 'private');
					await jest.advanceTimersByTimeAsync(65_000);
				});
				expect(result.current).toMatchObject([{ status: 'failed', error: 'Federation_Matrix_Send_failed' }]);
				expect(requests()).toHaveLength(0);
				expect(encrypt).toHaveBeenCalledTimes(1);
				unmount();
			},
		);

		it('can cancel directory recovery while checking the audience after a denied key share', async () => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			mockedPost.mockRejectedValueOnce(fenced);
			denyRoomKey('send');
			const lookup = Promise.withResolvers<never>();
			mockedPost.mockReturnValueOnce(lookup.promise);
			await act(async () => {
				await enter(chat, 'waiting');
				await jest.advanceTimersByTimeAsync(1500);
			});
			await act(async () => {
				result.current[0].cancel?.();
				await tick();
			});
			expect(result.current).toMatchObject([{ status: 'failed', error: 'Federation_Matrix_Send_stopped' }]);
			await act(async () => {
				lookup.resolve({ result: { ...info, audience: '2'.repeat(64) } } as never);
				await tick();
			});
			expect(result.current[0].error).toBe('Federation_Matrix_Send_stopped');
			expect(requests()).toHaveLength(0);
			unmount();
		});

		it('distinguishes a sealed send refused at commit from a changed audience before posting', async () => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			const fresh = { ...info, audience: '2'.repeat(64) };
			mockedPost
				.mockResolvedValueOnce({ result: info } as never)
				.mockRejectedValueOnce(unavailable)
				.mockResolvedValueOnce({ result: fresh } as never);
			await act(async () => {
				await enter(chat, 'sealed');
				await jest.advanceTimersByTimeAsync(2000);
			});
			expect(result.current).toMatchObject([{ status: 'failed', error: 'Federation_Matrix_Outbox_sealed_recipients' }]);
			mockedPost.mockResolvedValueOnce({ result: { status: 'absent' } } as never).mockResolvedValueOnce({ result: fresh } as never);
			await act(async () => {
				result.current[0].retry();
				await tick();
			});
			expect(result.current).toMatchObject([{ status: 'failed', error: 'Federation_Matrix_Outbox_sealed_recipients' }]);
			expect(requests()).toHaveLength(1);
			expect(encrypt).toHaveBeenCalledTimes(1);
			unmount();
		});

		async function reviewedSend(outcome: string) {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			const reviewed = { ...info, audience: '2'.repeat(64), peers: type === 'p' ? [...peers, '@new:rc1'] : peers };
			let roster = reviewed;
			let receipt = 'absent';
			mockedPost.mockResolvedValueOnce({ result: info } as never).mockRejectedValueOnce({ errorType: 'error-forbidden' });
			mockedPost.mockImplementation(async (path: string, params?: { op?: string }) => {
				if (params?.op === 'delivery') {
					if (receipt === 'offline') throw new TypeError('offline');
					return { result: { status: receipt } } as never;
				}
				return (path === '/v1/federation.e2ee' ? { result: roster } : { success: true }) as never;
			});
			await act(async () => {
				await enter(chat, 'original text');
				await tick();
			});
			Object.assign(inputFor(chat), { text: 'next draft' });
			const old = result.current[0].id;
			const review = async () => {
				expect(result.current[0].review).toBeDefined();
				await act(async () => {
					result.current[0].review?.();
					await tick();
				});
				const { reviewed: choice } = result.current[0];
				if (!choice) throw new Error('Missing recipient review');
				expect(choice.peers).toEqual(reviewed.peers);
				return choice;
			};
			const first = await review();
			act(() => first.cancel());
			expect(result.current[0].reviewed).toBeUndefined();
			const choice = await review();
			act(() => first.confirm());
			expect(requests()).toHaveLength(1);
			expect(encrypt).toHaveBeenCalledTimes(1);
			if (outcome === 'changed') roster = { ...reviewed, audience: '3'.repeat(64) };
			if (outcome === 'device') roster = { ...reviewed, deviceRevision: '3'.repeat(64) };
			if (outcome === 'login') localStorage.setItem('Meteor.loginToken', 'changed');
			if (outcome === 'dismissed') jest.mocked(hasOutbox).mockResolvedValueOnce(false);
			if (outcome === 'storage') jest.mocked(saveOutbox).mockRejectedValueOnce(new Error('full'));
			if (['accepted', 'conflict', 'offline'].includes(outcome)) receipt = outcome;
			encrypt.mockResolvedValue({ ...sealed, ciphertext: 'replacement' });
			await act(async () => {
				choice.confirm();
				choice.confirm();
				await tick();
			});
			expect(chat.composer?.text).toBe('next draft');
			unmount();
			return { rows: result.current, old, reviewed };
		}

		it('reviews sealed recipients and sends once with a new ID and ciphertext', async () => {
			const { rows, old, reviewed } = await reviewedSend('send');
			expect(requests()).toHaveLength(2);
			const [{ id }] = rows;
			expect(id).not.toBe(old);
			expect(requests()[1]).toMatchObject({
				matrixAudience: reviewed.audience,
				message: { _id: id, content: { ciphertext: 'replacement' } },
			});
			expect(encrypt).toHaveBeenLastCalledWith(roomId, reviewed.peers, 'original text', encryption, info.membership, reviewed.audience);
			expect(saveOutbox).toHaveBeenLastCalledWith(
				expect.anything(),
				expect.objectContaining({ text: 'original text', body: requests()[1] }),
				old,
			);
			expect(rows[0].reviewed).toBeUndefined();
		});

		it.each(['accepted', 'dismissed', 'login'])('does not resend a reviewed submission after %s', async (outcome) => {
			const { rows } = await reviewedSend(outcome);
			expect(requests()).toHaveLength(1);
			expect(rows).toHaveLength(0);
		});

		it.each(['changed', 'device', 'conflict', 'offline', 'storage'])('requires a new review after %s', async (outcome) => {
			const { rows, old } = await reviewedSend(outcome);
			expect(requests()).toHaveLength(1);
			expect(rows).toMatchObject([{ id: old, status: 'failed', text: 'original text' }]);
			expect(rows[0].reviewed).toBeUndefined();
			expect(rows[0].review).toBeDefined();
		});

		it.each(['quote', 'thread', 'thread quote'])(
			'keeps the original %s after reload and retries only the reviewed envelope',
			async (target) => {
				setupInput();
				stop();
				const threaded = target !== 'quote';
				const fallback = target === 'thread';
				const relation = {
					...(threaded && { rel_type: 'm.thread' as const, event_id: '$root', is_falling_back: fallback }),
					'm.in_reply_to': { event_id: '$previous' },
				};
				const content = { ...sealed, 'm.relates_to': relation };
				const message = { _id: 'old', rid, content, ...(threaded && { tmid: 'root', tshow: true }) };
				const body = {
					message,
					matrixAudience: info.audience,
					matrixDeviceRevision: info.deviceRevision,
					matrixMembership: info.membership,
				};
				jest.mocked(readOutbox).mockResolvedValueOnce([{ roomId, ts: Date.now(), text: 'restored', body }]);
				localStorage.setItem('rc-matrix:last-device', JSON.stringify([info.userId, deviceId]));
				const fresh = { ...info, audience: '2'.repeat(64) };
				let lost = true;
				mockedPost.mockImplementation(async (path: string, params?: { op?: string; rid?: string }) => {
					if (path === '/v1/chat.sendMessage') {
						if (lost) throw new TypeError('reply lost');
						return { success: true } as never;
					}
					if (!params?.rid) return { result: { status: 'active', userId: info.userId } } as never;
					return { result: params.op === 'delivery' ? { status: 'absent' } : fresh } as never;
				});
				encrypt.mockResolvedValue({ ...content, ciphertext: 'fresh' });
				stop = startMatrix(true);
				await tick();
				const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
				await act(async () => {
					result.current[0].retry();
					await tick();
					result.current[0].review?.();
					await tick();
				});
				expect(requests()).toHaveLength(0);
				await act(async () => {
					result.current[0].reviewed?.confirm();
					await tick();
				});
				expect(requests()).toHaveLength(1);
				expect(encrypt.mock.calls[0][6]).toEqual(
					threaded ? { thread: '$root', previous: '$previous', replyTo: fallback ? undefined : '$previous' } : { replyTo: '$previous' },
				);
				const [{ id, retry }] = result.current;
				expect(id).not.toBe('old');
				expect(requests()[0]).toMatchObject({ message: { ...message, _id: id, content: { ...content, ciphertext: 'fresh' } } });
				lost = false;
				await act(async () => {
					retry();
					await tick();
				});
				expect(requests()).toEqual([requests()[0], requests()[0]]);
				expect(encrypt).toHaveBeenCalledTimes(1);
				unmount();
			},
		);

		it.each(['accepted', 'conflict', 'offline'])('never posts twice if the delivery check says %s', async (status) => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			const checks: unknown[] = [];
			mockedPost.mockImplementation(async (path: string, params?: { op?: string; body: unknown }) => {
				if (params?.op === 'delivery') {
					checks.push(params.body);
					if (status === 'offline') throw new TypeError('connection lost');
					return { result: { status } } as never;
				}
				if (path === '/v1/federation.e2ee') return { result: info } as never;
				throw new TypeError('response lost');
			});
			await act(async () => {
				await enter(chat, 'sensitive text');
				await tick();
			});
			const [{ id, retry }] = result.current;
			await act(async () => {
				retry();
				await tick();
			});
			expect(requests()).toHaveLength(1);
			expect(checks).toEqual([
				{ messageId: id, sessionId: sealed.session_id, ciphertextHash: createHash('sha256').update(sealed.ciphertext).digest('hex') },
			]);
			expect(result.current).toMatchObject(status === 'accepted' ? [] : [{ id, status: 'failed' }]);
			unmount();
		});

		it('does not post before a sealed transaction is durable, or to a replacement login during the write', async () => {
			const { chat } = setupInput();
			const saving = Promise.withResolvers<void>();
			jest.mocked(saveOutbox).mockReturnValueOnce(saving.promise);
			await enter(chat, 'new submission');
			await tick();
			expect(saveOutbox).toHaveBeenCalledWith(
				{ uid: 'john.doe', userId: info.userId, deviceId },
				expect.objectContaining({
					roomId,
					body: expect.objectContaining({ message: expect.objectContaining({ content: sealed }) }),
				}),
			);
			expect(requests()).toHaveLength(0);
			localStorage.setItem('Meteor.loginToken', 'replaced');
			saving.resolve();
			await tick();
			expect(requests()).toHaveLength(0);
		});

		it('keeps the message available to retry if browser storage is full', async () => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			jest.mocked(saveOutbox).mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
			await act(async () => {
				await enter(chat, 'unsaved');
				await tick();
			});
			expect(result.current).toMatchObject([{ text: 'unsaved', status: 'failed', error: 'Federation_Matrix_Outbox_storage' }]);
			expect(requests()).toHaveLength(0);
			await act(async () => {
				result.current[0].retry();
				await tick();
			});
			expect(requests()).toHaveLength(1);
			unmount();
		});

		it.each(['accepted', 'absent', 'changed audience', 'dismissed elsewhere', 'different account'])(
			'reconciles an interrupted send on reload: %s',
			async (outcome) => {
				const { chat } = setupInput();
				mockedPost.mockImplementation(async (path: string) => {
					if (path === '/v1/federation.e2ee') return { result: info } as never;
					throw new TypeError('lost');
				});
				await enter(chat, 'interrupted');
				await tick();
				const [[, record]] = jest.mocked(saveOutbox).mock.calls;
				expect(requests()).toEqual([record.body]);
				stop();
				localStorage.setItem('rc-matrix:last-device', JSON.stringify([info.userId, deviceId]));
				jest.mocked(readOutbox).mockResolvedValueOnce([record]);
				mockedPost.mockImplementation(async (path: string, params?: { op?: string; rid?: string }) => {
					if (path !== '/v1/federation.e2ee') return { success: true } as never;
					if (!params?.rid)
						return { result: { status: 'active', userId: outcome === 'different account' ? '@other:hs' : info.userId } } as never;
					if (params.op === 'delivery') return { result: { status: outcome === 'accepted' ? 'accepted' : 'absent' } } as never;
					return { result: outcome === 'changed audience' ? { ...info, audience: '2'.repeat(64) } : info } as never;
				});
				stop = startMatrix(true);
				await tick();
				const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
				const id = record.body.message._id;
				expect(requests()).toHaveLength(1);
				const visible = outcome !== 'accepted' && outcome !== 'different account';
				expect(result.current).toMatchObject(visible ? [{ id, text: 'interrupted', status: 'failed' }] : []);
				const receiptScope = { uid: 'john.doe', userId: info.userId, deviceId };
				expect(jest.mocked(deleteOutbox).mock.calls).toEqual(outcome === 'accepted' ? [[receiptScope, id]] : []);
				if (outcome === 'dismissed elsewhere') jest.mocked(hasOutbox).mockResolvedValueOnce(false);
				await act(async () => {
					result.current[0]?.retry();
					await tick();
				});
				expect(requests()).toEqual(outcome === 'absent' ? [record.body, record.body] : [record.body]);
				const final = outcome === 'absent' ? 'sending' : 'failed';
				const failedAudience = outcome === 'changed audience' ? { error: 'Federation_Matrix_Outbox_sealed_recipients' } : {};
				expect(result.current).toMatchObject(
					visible && outcome !== 'dismissed elsewhere' ? [{ id, status: final, ...failedAudience }] : [],
				);
				expect(encrypt).toHaveBeenCalledTimes(1);
				unmount();
			},
		);

		it('keeps failures separate from new typing and retries the same sealed submission only once', async () => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			let fail = true;
			mockedPost.mockImplementation(async (path: string, params?: { op?: string }) => {
				if (params?.op === 'delivery') return { result: { status: 'absent' } } as never;
				if (path === '/v1/federation.e2ee') return { result: info } as never;
				if (fail) throw new TypeError('sensitive server details');
				return { success: true } as never;
			});
			await act(async () => {
				await enter(chat, 'private');
				Object.assign(inputFor(chat), { text: 'next' });
				await tick();
			});
			expect(result.current).toMatchObject([{ status: 'failed', text: 'private', error: 'Federation_Matrix_Send_failed' }]);
			const [{ id, retry }] = result.current;
			fail = false;
			await act(async () => {
				retry();
				retry();
				await tick();
			});
			expect(requests()).toHaveLength(2);
			expect(requests()[1]).toEqual(requests()[0]);
			expect(encrypt).toHaveBeenCalledTimes(1);
			expect(chat.composer?.text).toBe('next');
			const echo = createFakeMessage({ _id: id, rid, t: 'e2e', content: sealed, federation: { eventId: '$received', sender: peers[0] } });
			echo.u._id = 'john.doe';
			act(() => confirmMatrixEcho({ ...echo, content: { ...sealed, ciphertext: 'different' } }));
			expect(result.current).toMatchObject([{ id, status: 'sending' }]);
			act(() => confirmMatrixEcho(echo));
			expect(result.current).toHaveLength(0);
			unmount();
		});

		it('a stream echo releases the next send even if the first response is lost', async () => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			const gate = Promise.withResolvers<never>();
			mockedPost.mockImplementation(async (path: string) => {
				if (path === '/v1/federation.e2ee') return { result: info } as never;
				if (requests().length === 1) return gate.promise;
				return { success: true } as never;
			});
			await act(async () => {
				await enter(chat, 'same');
				await enter(chat, 'same');
				await tick();
			});
			expect(requests()).toHaveLength(1);
			const [a, b] = result.current;
			expect(a.id).not.toEqual(b.id);
			const echo = createFakeMessage({ _id: a.id, rid, t: 'e2e', content: sealed, federation: { eventId: '$received', sender: peers[0] } });
			echo.u._id = 'john.doe';
			await act(async () => {
				confirmMatrixEcho(echo);
				await tick();
				expect(requests()).toHaveLength(2);
				gate.reject(new TypeError('lost'));
				await tick();
			});
			expect(result.current).toMatchObject([{ id: b.id, status: 'sending' }]);
			unmount();
		});

		it('cancels a directory wait without sending, restoring over new input, or allowing a dismissed retry', async () => {
			const { chat } = setupInput();
			const { result, unmount } = renderHook(() => useMatrixOutbox(rid));
			mockedPost.mockRejectedValueOnce(fenced);
			await act(async () => {
				await enter(chat, 'waiting');
				await tick();
			});
			Object.assign(inputFor(chat), { text: 'new draft' });
			const [{ cancel, dismiss, retry }] = result.current;
			expect(cancel).toEqual(expect.any(Function));
			await act(async () => {
				cancel?.();
				await tick();
			});
			expect(result.current).toMatchObject([{ status: 'failed' }]);
			await act(async () => {
				dismiss();
				retry();
				await jest.advanceTimersByTimeAsync(2000);
			});
			expect(result.current).toHaveLength(0);
			expect(chat.composer?.text).toBe('new draft');
			expect(requests()).toHaveLength(0);
			unmount();
		});
	});

	describe('directory recovery', () => {
		const draft = { text: 'private' };
		const ready = { success: true, result: info };
		const sealed = { ...encryption, session_id: 'session', ciphertext: 'sealed' };
		const encrypt = jest.fn();
		let stop: () => void;

		const submit = (marker = true) => {
			const { chat, clear } = setup(marker);
			const { composer } = chat;
			if (!composer?.composerRef.current) throw new Error('Expected composer');
			Object.assign(composer, draft);
			return { chat, clear, composer, input: composer.composerRef.current };
		};

		beforeEach(() => {
			jest.useFakeTimers();
			jest.spyOn(crypto.subtle, 'digest').mockImplementation(
				async (_, bytes) =>
					createHash('sha256')
						.update(bytes as Uint8Array)
						.digest().buffer as ArrayBuffer,
			);
			encrypt.mockResolvedValue(sealed);
			jest.spyOn(MatrixDevice, 'open').mockResolvedValue({ encrypt, close: jest.fn() } as unknown as MatrixDevice);
			mockedPost.mockImplementation(async (path: string) => (path === '/v1/federation.e2ee' ? ready : { success: true }) as never);
			stop = startMatrix();
		});

		afterEach(() => {
			stop();
			jest.restoreAllMocks();
			jest.useRealTimers();
		});

		it('keeps one visible pending draft across overlapping submits, then sends once with fresh room info', async () => {
			const { chat, clear } = submit();
			mockedPost.mockRejectedValueOnce(fenced).mockRejectedValueOnce(fenced);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(500);
			expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'info', message: 'Federation_Matrix_Send_retrying' });
			expect(mockedPost).toHaveBeenCalledTimes(1);
			expect(await sendMessage(chat, draft)).toBe(false);
			expect(clear).not.toHaveBeenCalled();
			expect(requests()).toEqual([]);
			await jest.advanceTimersByTimeAsync(4000);
			expect(await sent).toBe(true);
			expect(requests()).toEqual([
				expect.objectContaining({ matrixAudience: info.audience, message: expect.objectContaining({ content: sealed }) }),
			]);
			expect(clear).toHaveBeenCalledTimes(1);
			expect(delivery.prepare).not.toHaveBeenCalled();
		});

		it.each(['query', 'send', 'precommit'])('checks fresh authorization after a refused %s', async (op) => {
			const { chat, clear } = submit();
			if (op !== 'precommit') {
				jest.mocked(MatrixDevice.open).mockImplementationOnce(
					async (_, __, request) =>
						({
							encrypt: encrypt.mockImplementationOnce(() =>
								op === 'query'
									? request('query', { device_keys: { [peers[1]]: [] } })
									: request('send', { type: 'm.room.encrypted', txnId: 'share', messages: {} }),
							),
							close: jest.fn(),
						}) as unknown as MatrixDevice,
				);
			}
			mockedPost
				.mockResolvedValueOnce(ready as never)
				.mockRejectedValueOnce(unavailable)
				.mockResolvedValueOnce(ready as never);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(2000);
			expect(await sent).toBe(true);
			expect(mockedPost.mock.calls[2][1]).toMatchObject({ op: 'info', rid });
			expect(requests().at(-1)).toMatchObject({ matrixDeviceRevision: info.deviceRevision, matrixAudience: info.audience });
			expect(requests()).toEqual(op === 'precommit' ? [requests()[0], requests()[0]] : [requests()[0]]);
			expect(clear).toHaveBeenCalledTimes(1);
		});

		it.each(['draft', 'undo', 'composer', 'user', 'login', 'logout', 'session', 'room', 'quote', 'staged file', 'edit', 'pagehide'])(
			'stops after a change to %s without clearing or resuming',
			async (change) => {
				const { chat, clear, composer, input } = submit();
				mockedPost.mockRejectedValueOnce(fenced);
				const sent = sendMessage(chat, draft);
				await jest.advanceTimersByTimeAsync(200);
				if (change === 'draft') Object.assign(composer, { text: 'new draft' });
				if (change === 'undo') {
					Object.assign(composer, { text: 'typing' });
					input.dispatchEvent(new Event('input'));
					Object.assign(composer, draft);
				}
				if (change === 'composer') Object.assign(chat, { composer: { ...composer } });
				if (change === 'user') mockedGetUserId.mockReturnValue('different');
				if (change === 'login') localStorage.setItem('Meteor.loginToken', 'replaced');
				if (change === 'logout') localStorage.removeItem('Meteor.loginToken');
				if (change === 'session') stop();
				if (change === 'room') jest.mocked(chat.data.getRoom).mockResolvedValue(createFakeRoom());
				if (change === 'quote') composer.quotedMessages.get = () => [createFakeMessage()];
				if (change === 'staged file') composer.uploads.get = () => [{ id: 'later' }] as never;
				if (change === 'edit') chat.currentEditingMessage.getMID = () => 'another';
				if (change === 'pagehide') window.dispatchEvent(new Event('pagehide'));
				await jest.advanceTimersByTimeAsync(65_000);
				expect(await sent).toBe(false);
				expect(mockedPost).toHaveBeenCalledTimes(1);
				expect(clear).not.toHaveBeenCalled();
				expect(mockedDispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Send_stopped' });
			},
		);

		it('returns control of the same draft immediately after an explicit Cancel', async () => {
			const { chat, composer, clear } = submit();
			const { result } = renderHook(() => useMatrixSendWait(chat));
			mockedPost.mockRejectedValueOnce(fenced);
			const sent = sendMessage(chat, draft);
			await act(() => jest.advanceTimersByTimeAsync(200));
			const cancel = result.current;
			if (!cancel) throw new Error('Cancel is missing');
			await act(async () => {
				cancel();
				await sent;
			});
			expect(result.current).toBeUndefined();
			expect(getMatrixNotice(chat)).toBeUndefined();
			expect(composer.text).toBe(draft.text);
			expect(clear).not.toHaveBeenCalled();
			expect(requests()).toHaveLength(0);
			expect(mockedDispatchToastMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
		});

		it('cancels immediately when editing starts during backoff', async () => {
			const { chat, composer, clear } = submit();
			let notify!: () => void;
			composer.editing.subscribe = (listener) => {
				notify = listener;
				return jest.fn();
			};
			mockedPost.mockRejectedValueOnce(fenced);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(200);
			chat.currentEditingMessage.getMID = () => 'edited';
			notify();
			await jest.advanceTimersByTimeAsync(0);
			expect(mockedDispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Send_stopped' });
			expect(await sent).toBe(false);
			expect(clear).not.toHaveBeenCalled();
			expect(mockedPost).toHaveBeenCalledTimes(1);
		});

		it.each(['audience', 'second fence', 'clear', 'denied', 'unsigned'])('does not continue on %s after an outage', async (change) => {
			const { chat, clear } = submit(false);
			mockedPost.mockRejectedValueOnce(fenced);
			const audience = '2'.repeat(64);
			if (change === 'second fence') mockedPost.mockRejectedValueOnce({ ...fenced, matrixAudience: audience });
			if (change === 'unsigned') mockedPost.mockRejectedValueOnce({ errorType: 'error-matrix-unsigned-device' });
			if (change === 'denied') mockedPost.mockRejectedValueOnce({ errorType: 'error-not-allowed' });
			if (change === 'audience') mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, audience } } as never);
			if (change === 'clear') mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(65_000);
			expect(await sent).toBe(false);
			expect(mockedPost).toHaveBeenCalledTimes(2);
			expect(delivery.prepare).not.toHaveBeenCalled();
			expect(requests()).toEqual([]);
			expect(clear).not.toHaveBeenCalled();
			const notice = getMatrixNotice(chat);
			expect(notice?.type === 'stopped' ? notice.reason : undefined).toBe(
				['audience', 'second fence', 'clear'].includes(change) ? 'recipients' : undefined,
			);
			const labels: Record<string, string> = {
				unsigned: 'Federation_Matrix_Device_unsigned',
				denied: 'Federation_Matrix_Send_failed',
			};
			const label = labels[change] ?? 'Federation_Matrix_Send_stopped';
			expect(mockedDispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: label });
		});

		it.each(['membership', 'peer', 'identity', 'audience', 'device revision'])(
			'rejects changed %s after precommit refusal',
			async (change) => {
				const { chat, clear } = submit();
				const fresh = {
					...info,
					...(change === 'membership' && { membership: 'c'.repeat(64) }),
					...(change === 'device revision' && { deviceRevision: 'e'.repeat(64) }),
					...(change === 'peer' && { peers: [peers[0], '@else:hs1'] }),
					...(change === 'identity' && { userId: peers[1] }),
					...(change === 'audience' && { audience: '2'.repeat(64) }),
				};
				mockedPost
					.mockResolvedValueOnce(ready as never)
					.mockRejectedValueOnce(unavailable)
					.mockResolvedValueOnce({ success: true, result: fresh } as never);
				const sent = sendMessage(chat, draft);
				await jest.advanceTimersByTimeAsync(65_000);
				expect(await sent).toBe(false);
				expect(mockedPost).toHaveBeenCalledTimes(3);
				expect(requests()).toHaveLength(1);
				expect(clear).not.toHaveBeenCalled();
			},
		);

		it('rechecks the draft after sealing the retry and before posting', async () => {
			const { chat, clear, composer } = submit();
			mockedPost.mockRejectedValueOnce(fenced);
			encrypt.mockImplementationOnce(async () => {
				Object.assign(composer, { text: 'new' });
				return sealed;
			});
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(2000);
			expect(await sent).toBe(false);
			expect(encrypt).toHaveBeenCalledTimes(1);
			expect(requests()).toEqual([]);
			expect(clear).not.toHaveBeenCalled();
		});

		it('expires after a minute with no more requests and leaves the draft ready for a manual send', async () => {
			const { chat, clear } = submit();
			mockedPost.mockRejectedValue(fenced);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(59_000);
			const attempts = mockedPost.mock.calls.length;
			expect(attempts).toBeGreaterThan(3);
			expect(attempts).toBeLessThan(20);
			expect(clear).not.toHaveBeenCalled();
			await jest.advanceTimersByTimeAsync(1000);
			expect(await sent).toBe(false);
			expect(getMatrixNotice(chat)).toMatchObject({ type: 'stopped', reason: 'timeout' });
			expect(mockedDispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Send_stopped' });
			await jest.advanceTimersByTimeAsync(60_000);
			expect(mockedPost).toHaveBeenCalledTimes(attempts);
			mockedPost.mockResolvedValueOnce(ready as never).mockResolvedValueOnce({ success: true } as never);
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(clear).toHaveBeenCalledTimes(1);
		});

		it('ignores a delayed info reply after the retry window ends', async () => {
			const { chat, clear } = submit();
			const delayed = Promise.withResolvers<typeof ready>();
			mockedPost.mockRejectedValueOnce(fenced).mockReturnValueOnce(delayed.promise as never);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(60_000);
			expect(await sent).toBe(false);
			delayed.resolve(ready);
			await jest.advanceTimersByTimeAsync(1000);
			expect(requests()).toEqual([]);
			expect(clear).not.toHaveBeenCalled();
		});

		it.each([
			unavailable,
			{ ...unavailable, matrixAudience: 'F'.repeat(64) },
			{ errorType: 'error-unauthorized', matrixAudience: info.audience },
			new Error('Matrix device directory temporarily unavailable'),
			new TypeError('timeout'),
		])('never infers temporary failure from malformed or unknown info %#', async (error) => {
			const { chat, clear } = submit();
			mockedPost.mockRejectedValueOnce(error);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(65_000);
			expect(await sent).toBe(false);
			expect(mockedPost).toHaveBeenCalledTimes(1);
			expect(clear).not.toHaveBeenCalled();
		});

		it.each([false, true])('resumes only the remaining files and keeps the caption with the last one (changed: %s)', async (changed) => {
			const { chat, clear, composer } = submit();
			let files = ['first', 'second'].map((id) => ({ id, file: new File([id], id), matrix: { voice: false }, percentage: 100 }));
			const remove = jest.fn((id) => {
				files = files.filter((file) => file.id !== id);
			});
			Object.assign(composer.uploads, {
				get: () => files,
				getProcessingUploads: () => false,
				setProcessingUploads: jest.fn(),
				removeUpload: remove,
			});
			const prepared = async (file: File) =>
				({
					body: file.name,
					file: { url: `mxc://matrix.test/${file.name}` },
				}) as MatrixMediaContent;
			const prepare = jest.mocked(MatrixMedia.prepareMatrixMedia).mockImplementationOnce(prepared).mockImplementationOnce(prepared);
			mockedPost
				.mockResolvedValueOnce(ready as never)
				.mockResolvedValueOnce({ success: true } as never)
				.mockRejectedValueOnce(unavailable);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(200);
			expect(remove.mock.calls).toEqual([['first']]);
			if (changed) files = [{ ...files[0], file: new File(['different'], 'second') }];
			await jest.advanceTimersByTimeAsync(2000);
			expect(await sent).toBe(!changed);
			expect(remove.mock.calls).toEqual(changed ? [['first']] : [['first'], ['second']]);
			expect(prepare).toHaveBeenCalledTimes(2);
			expect(requests()).toHaveLength(changed ? 2 : 3);
			expect(encrypt.mock.calls.at(-1)?.[2]).toMatchObject({ body: draft.text });
			expect(clear).toHaveBeenCalledTimes(changed ? 0 : 1);
		});

		it('releases the submit lock at the deadline even if sealing is still pending, and discards late ciphertext', async () => {
			const { chat, clear } = submit();
			const delayed = Promise.withResolvers<typeof sealed>();
			encrypt.mockReturnValueOnce(delayed.promise);
			mockedPost.mockRejectedValueOnce(fenced);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(60_000);
			expect(mockedDispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Send_stopped' });
			expect(await sent).toBe(false);
			delayed.resolve(sealed);
			await jest.advanceTimersByTimeAsync(1000);
			expect(requests()).toEqual([]);
			expect(clear).not.toHaveBeenCalled();
		});

		it('does not automatically repeat an ambiguous acknowledgement after recovery', async () => {
			const { chat, clear } = submit();
			mockedPost
				.mockRejectedValueOnce(fenced)
				.mockResolvedValueOnce(ready as never)
				.mockRejectedValueOnce(new TypeError('timeout'));
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(65_000);
			expect(await sent).toBe(false);
			expect(requests()).toHaveLength(1);
			expect(clear).not.toHaveBeenCalled();
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(requests()[1]).toEqual(requests()[0]);
			expect(encrypt).toHaveBeenCalledTimes(1);
		});

		it('never repeats a claim even if it returns the directory code', async () => {
			const { chat, clear } = submit();
			jest.mocked(MatrixDevice.open).mockImplementationOnce(
				async (_, __, request) =>
					({
						encrypt: () => request('claim', { one_time_keys: { [peers[1]]: { B: 'signed_curve25519' } } }),
						close: jest.fn(),
					}) as unknown as MatrixDevice,
			);
			mockedPost.mockResolvedValueOnce(ready as never).mockRejectedValueOnce(unavailable);
			const sent = sendMessage(chat, draft);
			await jest.advanceTimersByTimeAsync(65_000);
			expect(await sent).toBe(false);
			expect(mockedPost).toHaveBeenCalledTimes(2);
			expect(clear).not.toHaveBeenCalled();
		});
	});

	describe('encrypted edits', () => {
		const target = '$original';
		const content = { algorithm: 'm.megolm.v1.aes-sha2', session_id: 'session', ciphertext: 'sealed' } as const;
		const relation = { rel_type: 'm.replace', event_id: target };
		const original = {
			...createFakeMessage({
				_id: 'original-rc-id',
				rid,
				msg: 'previous edit',
				u: { _id: 'john.doe', username: 'john' },
				t: 'e2e',
				e2e: 'done',
				content,
			}),
			federation: {
				eventId: target,
				sender: info.userId,
				replacement: {
					eventId: '$prior-edit',
					sender: info.userId,
					originServerTs: 1,
					content: { ...content, 'm.relates_to': relation },
				},
			},
			matrixText: true,
		};
		const encrypt = jest.fn();
		let stop: () => void;

		const edit = (marker = true) => {
			const { chat, clear } = setup(marker);
			const { composer } = chat;
			if (!composer) throw new Error('Expected composer');
			const setEditingMode = jest.fn();
			Object.assign(composer, { text: 'revision', setEditingMode });
			const editor = new CurrentEditingMessage(chat);
			editor.setMID(original._id);
			Object.assign(chat, { currentEditingMessage: editor });
			const discardDraft = jest.fn();
			Object.assign(chat.data, { canUpdateMessage: jest.fn().mockResolvedValue(true), discardDraft });
			jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
			return { chat, clear, composer, editor, setEditingMode, discardDraft };
		};

		beforeEach(() => {
			encrypt.mockResolvedValue({ ...content, 'm.relates_to': relation });
			jest.spyOn(MatrixDevice, 'open').mockResolvedValue({ encrypt, close: jest.fn() } as unknown as MatrixDevice);
			mockedPost.mockImplementation(
				async (path: string) => (path === '/v1/federation.e2ee' ? { success: true, result: info } : { success: true }) as never,
			);
			stop = startMatrix();
		});

		afterEach(() => {
			stop();
			jest.restoreAllMocks();
		});

		it('edits an ordinary rich reply by its own event, never its quoted target', async () => {
			const { chat } = edit();
			jest.mocked(chat.data.findMessageByID).mockResolvedValue({
				...original,
				content: { ...content, 'm.relates_to': { 'm.in_reply_to': { event_id: '$quoted' } } },
			});
			expect(await sendMessage(chat, { text: 'revision' })).toBe(true);
			expect(encrypt.mock.calls[0][6]).toBe(target);
			expect(requests()[0]).toMatchObject({ message: { content: { 'm.relates_to': relation } } });
		});

		it('stops immediately if another revision arrives while the first info lookup is unavailable', async () => {
			const { chat, editor, clear } = edit();
			mockedGetMessage.mockReturnValue(original);
			mockedPost.mockRejectedValueOnce(fenced);
			const waiting = Promise.withResolvers<void>();
			mockedDispatchToastMessage.mockImplementationOnce(() => waiting.resolve());
			const sent = sendMessage(chat, { text: 'revision' });
			await waiting.promise;
			const latest = { ...original, federation: { ...original.federation, replacementRevision: 4 } };
			mockedGetMessage.mockReturnValue(latest);
			jest.mocked(chat.data.findMessageByID).mockResolvedValue(latest);
			const notify = jest.mocked(Messages.useStore.subscribe).mock.calls.at(-1)?.[0];
			notify?.(Messages.state, Messages.state);
			expect(await sent).toBe(false);
			expect(mockedPost).toHaveBeenCalledTimes(1);
			expect(editor.getMID()).toBe(original._id);
			expect(clear).not.toHaveBeenCalled();
		});

		it('recovers the submitted edit without replacing a different message', async () => {
			const { chat, editor, clear } = edit();
			mockedPost.mockRejectedValueOnce(fenced);
			expect(await sendMessage(chat, { text: 'revision' })).toBe(true);
			expect(requests()).toEqual([
				expect.objectContaining({
					message: expect.objectContaining({ content: expect.objectContaining({ 'm.relates_to': relation }) }),
				}),
			]);
			expect(editor.getMID()).toBeUndefined();
			expect(clear).toHaveBeenCalledTimes(1);
		});

		it('shows the previous revision only for a matching, unconfirmed local edit and never posts it twice', async () => {
			const { chat } = edit();
			const entered = Promise.withResolvers<void>();
			const response = Promise.withResolvers<never>();
			mockedPost.mockResolvedValueOnce({ success: true, result: info } as never).mockImplementationOnce(() => {
				entered.resolve();
				return response.promise;
			});
			const pending = sendMessage(chat, { text: 'revision' });
			await entered.promise;
			const echo = {
				...original,
				msg: 'revision',
				federation: { ...original.federation, replacement: { ...original.federation.replacement, eventId: '$new' } },
			};
			const other = {
				...echo,
				msg: 'another device',
				federation: {
					...echo.federation,
					replacement: { ...echo.federation.replacement, content: { ...echo.federation.replacement.content, ciphertext: 'different' } },
				},
			};
			const removed = { ...echo, _hidden: true, msg: '' };
			const visible = (message: IMessage) => visibleMatrixRevision(message, getMatrixNotice(chat));
			const inFlight = getMatrixNotice(chat);
			response.reject(new Error('offline'));
			expect(await pending).toBe(false);
			expect(visibleMatrixRevision(echo, inFlight).msg).toBe('previous edit');
			expect(visible(echo).msg).toBe('previous edit');
			expect(visible(other)).toBe(other);
			expect(visible(removed)).toBe(removed);
			expect(echo.msg).toBe('revision');
			expect(await sendMessage(chat, { text: 'revision' })).toBe(false);
			expect(requests()).toHaveLength(1);
			const notice = getMatrixNotice(chat);
			if (notice?.type !== 'edit') throw new Error('Missing delivery check');
			jest.mocked(sdk.rest.get).mockResolvedValueOnce({ message: echo } as never);
			expect(await notice.check()).toBe(true);
			expect(visible(echo).msg).toBe('revision');
		});

		it('checks a lost edit acknowledgement without posting again or accepting a different revision', async () => {
			const { chat, editor, clear } = edit();
			mockedPost.mockResolvedValueOnce({ success: true, result: info } as never).mockRejectedValueOnce(new Error('offline'));
			expect(await sendMessage(chat, { text: 'revision' })).toBe(false);
			const notice = getMatrixNotice(chat);
			if (notice?.type !== 'edit') throw new Error('Missing delivery check');
			const result = (ciphertext: string) => ({
				message: {
					...original,
					federation: {
						...original.federation,
						replacement: {
							...original.federation.replacement,
							eventId: '$new',
							content: { ...original.federation.replacement.content, ciphertext },
						},
					},
				},
			});
			jest
				.mocked(sdk.rest.get)
				.mockResolvedValueOnce(result('other') as never)
				.mockResolvedValueOnce(result('sealed') as never);
			expect(await notice.check()).toBe(false);
			expect(editor.getMID()).toBe(original._id);
			expect(clear).not.toHaveBeenCalled();
			expect(await notice.check()).toBe(true);
			expect(editor.getMID()).toBeUndefined();
			expect(clear).toHaveBeenCalledTimes(1);
			expect(requests()).toHaveLength(1);
			expect(getMatrixNotice(chat)).toBeUndefined();
		});

		it('does not discard a newer draft after checking an earlier edit', async () => {
			const { chat, composer, clear } = edit();
			mockedPost.mockResolvedValueOnce({ success: true, result: info } as never).mockRejectedValueOnce(new Error('offline'));
			await sendMessage(chat, { text: 'revision' });
			const notice = getMatrixNotice(chat);
			if (notice?.type !== 'edit') throw new Error('Missing delivery check');
			Object.assign(composer, { text: 'something else' });
			expect(await notice.check()).toBe(false);
			expect(clear).not.toHaveBeenCalled();
			expect(requests()).toHaveLength(1);
		});

		it('keeps a failed revision in the editor, then replaces the same original on every successful edit', async () => {
			const { chat, clear, editor, setEditingMode, discardDraft } = edit(false);
			mockedPost.mockResolvedValueOnce({ success: true, result: info } as never).mockRejectedValueOnce({ errorType: 'error-not-allowed' });
			const draft = { text: 'revision', previewUrls: ['https://private.invalid'] };
			expect(await sendMessage(chat, draft)).toBe(false);
			expect(editor.getMID()).toBe(original._id);
			expect(clear).not.toHaveBeenCalled();
			expect(setEditingMode).not.toHaveBeenCalled();
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(editor.getMID()).toBeUndefined();
			expect(setEditingMode).toHaveBeenCalledWith(false);
			expect(clear).toHaveBeenCalledTimes(1);
			expect(discardDraft).toHaveBeenCalledWith(original._id);
			editor.setMID(original._id);
			expect(await sendMessage(chat, { text: 'next revision' })).toBe(true);
			expect(encrypt.mock.calls).toEqual(
				['revision', 'revision', 'next revision'].map((text) => [roomId, peers, text, encryption, info.membership, info.audience, target]),
			);
			const posts = requests();
			expect(posts).toHaveLength(3);
			const ids = new Set([original._id, target]);
			for (const body of posts) {
				expect(body).toEqual({
					message: { _id: expect.any(String), rid, t: 'e2e', e2e: 'pending', content: { ...content, 'm.relates_to': relation } },
					matrixDeviceRevision: info.deviceRevision,
					matrixAudience: info.audience,
					...(info.membership && { matrixMembership: info.membership }),
				});
				const { message } = body as { message: { _id: string } };
				expect(ids.has(message._id)).toBe(false);
				ids.add(message._id);
			}
			expect(delivery.prepare).not.toHaveBeenCalled();
			expect(mockedProcessMessageEditing).not.toHaveBeenCalled();
			expect(mockedStoreMessage).not.toHaveBeenCalled();
		});

		it.each(['different sender', 'permission lost', 'clear room', 'empty', 'quote', 'cancelled'])(
			'never falls through on %s',
			async (reason) => {
				const { chat, clear, composer, editor } = edit(false);
				if (reason === 'different sender') {
					jest.mocked(chat.data.findMessageByID).mockResolvedValue({ ...original, federation: { eventId: target, sender: peers[1] } });
				}
				if (reason === 'permission lost') jest.mocked(chat.data.canUpdateMessage).mockResolvedValue(false);
				if (reason === 'clear room') mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
				if (reason === 'quote') composer.quotedMessages.get = () => [original];
				if (reason === 'cancelled')
					mockedPost.mockImplementationOnce(async () => {
						editor.setMID('another-message');
						return { success: true, result: info } as never;
					});
				expect(await sendMessage(chat, { text: reason === 'empty' ? '' : 'revision' })).toBe(false);
				expect(clear).not.toHaveBeenCalled();
				expect(encrypt).not.toHaveBeenCalled();
				expect(mockedPost.mock.calls.map(([path]) => path)).toEqual(['/v1/federation.e2ee']);
				expect(delivery.prepare).not.toHaveBeenCalled();
				expect(mockedProcessMessageEditing).not.toHaveBeenCalled();
			},
		);

		it('keeps new typing in the same editor while the submitted revision is in flight', async () => {
			const { chat, clear, composer, editor } = edit();
			encrypt.mockImplementationOnce(async () => {
				Object.assign(composer, { text: 'still typing' });
				return { ...content, 'm.relates_to': relation };
			});
			expect(await sendMessage(chat, { text: 'revision' })).toBe(true);
			expect(editor.getMID()).toBe(original._id);
			expect(composer.text).toBe('still typing');
			expect(clear).not.toHaveBeenCalled();
		});

		it('does not close a newer edit when a previous acknowledgement arrives', async () => {
			const { chat, clear, editor } = edit();
			encrypt.mockImplementationOnce(async () => {
				editor.setMID('next-message');
				return { ...content, 'm.relates_to': relation };
			});
			expect(await sendMessage(chat, { text: 'revision' })).toBe(true);
			expect(editor.getMID()).toBe('next-message');
			expect(clear).not.toHaveBeenCalled();
		});
	});

	describe('uncertain delivery', () => {
		const draft = { text: 'private' };
		const encrypt = jest.fn();
		let stop: () => void;

		beforeEach(() => {
			let index = 0;
			encrypt.mockImplementation(async () => ({ ...encryption, session_id: 'session', ciphertext: `sealed-${++index}` }));
			jest.spyOn(MatrixDevice, 'open').mockResolvedValue({ encrypt, close: jest.fn() } as unknown as MatrixDevice);
			let lost = true;
			mockedPost.mockImplementation(async (path: string) => {
				if (path === '/v1/federation.e2ee') {
					const result = lost ? info : { ...info, deviceRevision: 'e'.repeat(64), audience: '2'.repeat(64) };
					return { success: true, result } as never;
				}
				if (lost) {
					lost = false;
					throw new TypeError('response lost after insertion');
				}
				return { success: true, message: { e2e: 'pending' } } as never;
			});
			stop = startMatrix();
		});

		afterEach(() => {
			stop();
			jest.restoreAllMocks();
		});

		it('retries one sealed message, clears on pending acknowledgement, then lets the user send identical text again', async () => {
			const { chat, clear } = setup();
			let sequence = 0;
			jest
				.mocked(chat.data.composeMessage)
				.mockImplementation(async (msg) => createFakeMessage({ rid, msg, _id: `submission-${++sequence}` }));
			expect(await sendMessage(chat, draft)).toBe(false);
			expect(clear).not.toHaveBeenCalled();
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(clear).toHaveBeenCalledTimes(1);
			const [submitted, retried] = requests();
			expect(submitted).toMatchObject({ message: { _id: 'submission-1' } });
			expect(retried).toEqual(submitted);
			expect(encrypt).toHaveBeenCalledTimes(1);
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(requests()[2]).toMatchObject({
				message: { content: { ciphertext: 'sealed-2' } },
				matrixAudience: '2'.repeat(64),
			});
			expect(requests()[2]).not.toMatchObject({ message: { _id: 'submission-1' } });
			expect(clear).toHaveBeenCalledTimes(2);
		});

		it('does not send twice when the user submits again while waiting for the first acknowledgement', async () => {
			const { chat, clear } = setup();
			await Promise.all([sendMessage(chat, draft), sendMessage(chat, draft)]);
			expect(requests()).toHaveLength(1);
			expect(clear).not.toHaveBeenCalled();
		});

		it('preserves edits made in flight and sends them as a new message', async () => {
			const { chat, clear } = setup();
			const { composer } = chat;
			if (!composer) throw new Error('Expected composer');
			Object.assign(composer, { text: draft.text });
			await sendMessage(chat, draft);
			encrypt.mockImplementationOnce(async () => {
				Object.assign(composer, { text: 'still typing' });
				return { ...encryption, session_id: 'session', ciphertext: 'edited' };
			});
			expect(await sendMessage(chat, { text: 'edited' })).toBe(true);
			expect(requests()[1]).toMatchObject({ message: { content: { ciphertext: 'edited' } } });
			expect(clear).not.toHaveBeenCalled();
		});

		it('does not carry an uncertain send into another login', async () => {
			const { chat } = setup();
			await sendMessage(chat, draft);
			stop();
			localStorage.setItem('Meteor.loginToken', 'another-test-session');
			stop = startMatrix();
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(requests()[1]).toMatchObject({ message: { content: { ciphertext: 'sealed-2' } } });
		});

		it('retries a staged file without another encrypted upload, then removes it once', async () => {
			const { chat, clear } = setup();
			if (!chat.composer) throw new Error('Expected composer');
			const upload = { id: 'media', file: new File(['secret'], 'private'), matrix: { voice: false }, percentage: 100 };
			const remove = jest.fn();
			Object.assign(chat.composer.uploads, {
				get: () => [upload],
				getProcessingUploads: () => false,
				setProcessingUploads: jest.fn(),
				removeUpload: remove,
			});
			const prepare = jest.mocked(MatrixMedia.prepareMatrixMedia).mockResolvedValueOnce({
				msgtype: 'm.file',
				body: upload.file.name,
				filename: upload.file.name,
				info: { mimetype: 'application/octet-stream', size: upload.file.size },
				file: {
					url: 'mxc://matrix.test/media-123_abc',
					v: 'v2',
					key: { kty: 'oct', alg: 'A256CTR', ext: true, key_ops: ['encrypt', 'decrypt'], k: 'A'.repeat(43) },
					iv: 'A'.repeat(22),
					hashes: { sha256: 'A'.repeat(43) },
				},
			});
			expect(await sendMessage(chat, draft)).toBe(false);
			expect(remove).not.toHaveBeenCalled();
			expect(clear).not.toHaveBeenCalled();
			expect(await sendMessage(chat, draft)).toBe(true);
			expect(requests()[0]).toMatchObject({ matrixMediaId: 'media-123_abc' });
			expect(requests()[1]).toEqual(requests()[0]);
			expect(prepare).toHaveBeenCalledTimes(1);
			expect(remove.mock.calls).toEqual([['media']]);
			expect(clear).toHaveBeenCalledTimes(1);
		});
	});
	it.each([undefined, 'not-an-audience', 'g'.repeat(64)])('rejects audience %p before composing', async (audience) => {
		const { chat, clear } = setup();
		mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, audience } } as never);
		expect(await sendMessage(chat, { text: 'private' })).toBe(false);
		expect(chat.data.composeMessage).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
		expect(mockedPost.mock.calls.map(([path]) => path)).toEqual(['/v1/federation.e2ee']);
	});

	it.each([undefined, 'not-a-revision'])('rejects device revision %p before composing', async (deviceRevision) => {
		const { chat, clear } = setup();
		mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, deviceRevision } } as never);
		expect(await sendMessage(chat, { text: 'private' })).toBe(false);
		expect(chat.data.composeMessage).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
		expect(mockedPost.mock.calls.map(([path]) => path)).toEqual(['/v1/federation.e2ee']);
	});

	it('rejects a missing channel revision or a channel revision attached to a DM before composing', async () => {
		const { chat, clear } = setup();
		const result = { ...info, membership: type === 'd' ? 'f'.repeat(64) : undefined };
		mockedPost.mockResolvedValueOnce({ success: true, result } as never);
		expect(await sendMessage(chat, { text: 'private' })).toBe(false);
		expect(chat.data.composeMessage).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
	});

	it('checks the resolved state even before the room projection arrives; unavailable state never posts text or previews', async () => {
		const { chat, clear } = setup(false);
		mockedPost.mockRejectedValue(new Error('offline'));
		await sendMessage(chat, { text: 'private', previewUrls: ['https://private.invalid'] });
		expect(mockedPost.mock.calls).toEqual([['/v1/federation.e2ee', { rid, deviceId, op: 'info', body: {} }]]);
		expect(delivery.prepare).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
	});

	it('never sends in clear to a room that was encrypted, whatever the server says later', async () => {
		localStorage.setItem(`rc-matrix:encrypted-room:${rid}`, '1');
		const { chat, clear } = setup(false);
		mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
		expect(await sendMessage(chat, { text: 'private' })).toBe(false);
		expect(delivery.send).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
	});

	it('keeps clear Matrix messages on the normal route only when state is explicitly clear', async () => {
		const { chat, clear } = setup(false);
		const message = createFakeMessage({ rid, msg: 'clear' });
		mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
		delivery.send.mockResolvedValueOnce(message);
		await sendMessage(chat, { text: 'clear' });
		expect(mockedDispatchToastMessage).not.toHaveBeenCalled();
		expect(mockedPost.mock.calls.map(([path]) => path)).toEqual(['/v1/federation.e2ee']);
		expect(delivery.send).toHaveBeenCalledWith(expect.objectContaining({ rid, msg: 'clear' }), undefined);
		expect(clear).toHaveBeenCalled();
	});

	it.each([
		{ ...info, encryption: null },
		{ ...info, encryption: { algorithm: 'unknown' } },
		{ ...info, roomId: '!other:hs1' },
	])('never downgrades an encrypted room on a conflicting response %#', async (result) => {
		const { chat, clear } = setup();
		mockedPost.mockResolvedValueOnce({ success: true, result } as never);
		await sendMessage(chat, { text: 'private' });
		expect(delivery.prepare).not.toHaveBeenCalled();
		expect(mockedPost.mock.calls.map(([path]) => path)).toEqual(['/v1/federation.e2ee']);
		expect(clear).not.toHaveBeenCalled();
	});

	it('never hands a staged Matrix file to native upload confirmation when the server now reports a clear room', async () => {
		const { chat, clear } = setup(false);
		const selection = [{ id: 'secret', file: new File(['secret'], 'private'), matrix: { voice: false }, percentage: 100 }];
		if (!chat.composer) throw new Error('Expected composer');
		chat.composer.uploads.get = () => selection;
		mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
		expect(await sendMessage(chat, { text: 'caption' })).toBe(false);
		expect(mockedProcessMessageUploads).not.toHaveBeenCalled();
		expect(mockedPost.mock.calls.map(([path]) => path)).toEqual(['/v1/federation.e2ee']);
		expect(clear).not.toHaveBeenCalled();
	});

	it.each([
		{ recording: '', limit: -1 },
		{ recording: 'private audio', limit: 3 },
		{ recording: 'private audio', limit: 0 },
	])('preserves the voice recording and caption when the file is invalid at send time (limit: $limit)', async ({ recording, limit }) => {
		const { chat, clear } = setup();
		if (!chat.composer) throw new Error('Expected composer');
		jest.mocked(settings.peek).mockImplementation((id) => (id === 'FileUpload_MaxFileSize' ? limit : undefined));
		const bad = { id: 'voice', file: new File([recording], 'audio.mp3', { type: 'audio/mpeg' }), matrix: { voice: true }, percentage: 100 };
		const remove = jest.fn();
		const busy = jest.fn();
		Object.assign(chat.composer.uploads, {
			get: () => [bad],
			getProcessingUploads: () => false,
			setProcessingUploads: busy,
			removeUpload: remove,
		});
		const stop = startMatrix();
		try {
			mockedPost.mockResolvedValueOnce({ success: true, result: info } as never);
			expect(await sendMessage(chat, { text: 'caption' })).toBe(false);
			expect(mockedPost.mock.calls.map(([path]) => path)).toEqual(['/v1/federation.e2ee']);
			expect(busy).toHaveBeenLastCalledWith(false);
			expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: 'Federation_Matrix_Media_unsupported' });
			expect(remove).not.toHaveBeenCalled();
			expect(mockedProcessMessageUploads).not.toHaveBeenCalled();
			expect(clear).not.toHaveBeenCalled();
		} finally {
			stop();
		}
	});

	describe('encrypted threads', () => {
		const content = { ...encryption, session_id: 'session', ciphertext: 'sealed' } as const;
		const root = {
			...createFakeMessage({ _id: 'root', rid, t: 'e2e', e2e: 'done', content, federation: { eventId: '$root', sender: peers[1] } }),
			matrixText: true,
		};
		const relation = { 'rel_type': 'm.thread', 'event_id': '$root', 'is_falling_back': true, 'm.in_reply_to': { event_id: '$root' } };
		const input = { text: 'private reply', tmid: root._id, tshow: true };
		const sealed = { ...content, 'm.relates_to': relation };
		let stop: () => void;
		const encrypt = jest.fn();

		beforeEach(() => {
			encrypt.mockResolvedValue(sealed);
			jest.spyOn(MatrixDevice, 'open').mockResolvedValue({ encrypt, close: jest.fn() } as unknown as MatrixDevice);
			mockedPost.mockImplementation(
				async (path: string) => (path === '/v1/federation.e2ee' ? { success: true, result: info } : { success: true }) as never,
			);
			mockedGetMessage.mockImplementation((mid) => (mid === root._id ? root : undefined));
			stop = startMatrix();
		});

		afterEach(() => {
			stop();
			jest.restoreAllMocks();
		});

		const threadChat = (marker = true) => {
			const { chat, clear } = setup(marker);
			jest.mocked(chat.data.findMessageByID).mockResolvedValue(root);
			jest
				.mocked(chat.data.composeMessage)
				.mockImplementation(async (msg, { sendToChannel }) => createFakeMessage({ rid, msg, tmid: root._id, tshow: sendToChannel }));
			return { chat, clear };
		};

		describe('encrypted quotes', () => {
			const text = 'my response';
			const reply = { ...root, _id: 'reply', tmid: root._id, content: sealed, federation: { eventId: '$reply', sender: peers[1] } };
			const ordinary = { ...content, 'm.relates_to': { 'm.in_reply_to': { event_id: '$root' } } };

			const select = (chat: ChatAPI, ...messages: IMessage[]) => {
				if (!chat.composer) throw new Error('Expected composer');
				const quotes = messages.map((message) => limitQuoteChain(message, 2));
				chat.composer.quotedMessages.get = () => quotes;
				jest.mocked(chat.data.composeMessage).mockImplementation(async (body, { quotedMessages }) =>
					createFakeMessage({
						rid,
						tmid: chat.tmid,
						msg: quotedMessages.length ? `[ ](https://rc.invalid/?msg=${quotedMessages[0]._id})\n${body}` : body,
					}),
				);
			};

			it('retains the selected event after clearing it from a submitted thread reply', async () => {
				const { chat, clear } = threadChat();
				Object.assign(chat, { tmid: root._id });
				select(chat, reply);
				Object.assign(inputFor(chat), { text });
				clear.mockImplementation(() => Object.assign(inputFor(chat), { text: '' }));
				jest.mocked(inputFor(chat).dismissAllQuotedMessages).mockImplementation(async () => {
					inputFor(chat).quotedMessages.get = () => [];
				});
				mockedGetMessage.mockImplementation((mid) => [root, reply].find((item) => item._id === mid));
				const explicit = { ...relation, 'is_falling_back': false, 'm.in_reply_to': { event_id: '$reply' } };
				encrypt.mockResolvedValueOnce({ ...content, 'm.relates_to': explicit });
				const { result, unmount } = renderHook(() => useMatrixOutbox(rid, root._id));
				await act(async () => {
					expect(await sendMessage(chat, { text, fromComposer: true, tshow: true })).toBe(true);
				});
				await waitFor(() => expect(requests()).toHaveLength(1));
				expect(chat.composer?.quotedMessages.get()).toEqual([]);
				expect(result.current).toMatchObject([{ text, tmid: root._id, tshow: true }]);
				expect(requests()).toMatchObject([{ message: { tmid: root._id, tshow: true, content: { 'm.relates_to': explicit } } }]);
				unmount();
			});

			it('sends only typed text and the selected event, not an RC link or the quoted body', async () => {
				const { chat, clear } = setup();
				select(chat, { ...root, msg: 'previous secret', attachments: [{ text: 'attachment' }] });
				encrypt.mockResolvedValueOnce(ordinary);
				expect(await sendMessage(chat, { text })).toBe(true);
				expect(encrypt.mock.calls[0][2]).toBe(text);
				expect(encrypt.mock.calls[0][6]).toEqual({ replyTo: '$root' });
				expect(requests()[0]).toMatchObject({ message: { content: ordinary } });
				expect(JSON.stringify(requests())).not.toMatch(/rc\.invalid|my response|previous secret/);
				expect(chat.composer?.dismissAllQuotedMessages).toHaveBeenCalledTimes(1);
				expect(clear).toHaveBeenCalledTimes(1);
			});

			it.each([root, reply])('explicitly quotes $_id in the open thread instead of the fallback', async (message) => {
				const { chat } = threadChat();
				Object.assign(chat, { tmid: root._id });
				select(chat, message);
				const key = roomsQueryKeys.threadMessages(rid, root._id);
				queryClient.setQueryData(key, { pages: [{ items: [reply] }], pageParams: [0] });
				const replyTo = message.federation?.eventId;
				const explicit = { ...relation, 'is_falling_back': false, 'm.in_reply_to': { event_id: replyTo } };
				encrypt.mockResolvedValueOnce({ ...content, 'm.relates_to': explicit });
				try {
					expect(await sendMessage(chat, input)).toBe(true);
					expect(encrypt.mock.calls[0][2]).toBe(input.text);
					expect(encrypt.mock.calls[0][6]).toEqual({ thread: '$root', previous: '$reply', replyTo });
					expect(requests()[0]).toMatchObject({ message: { tmid: root._id, tshow: true, content: { 'm.relates_to': explicit } } });
				} finally {
					queryClient.removeQueries({ queryKey: key, exact: true });
				}
			});

			it('attaches a quote only to the encrypted file carrying the caption', async () => {
				const { chat } = setup();
				select(chat, root);
				const files = ['first', 'last'].map((id) => ({ id, file: new File([id], `${id}.txt`), matrix: { voice: false } }));
				if (!chat.composer) throw new Error('Expected composer');
				Object.assign(chat.composer.uploads, {
					get: () => files,
					getProcessingUploads: () => false,
					setProcessingUploads: jest.fn(),
					removeUpload: jest.fn(),
				});
				for (const { id, file } of files) {
					jest.mocked(MatrixMedia.prepareMatrixMedia).mockResolvedValueOnce({
						msgtype: 'm.file',
						body: file.name,
						filename: file.name,
						file: { url: `mxc://matrix.test/${id}` },
					} as MatrixMediaContent);
				}
				encrypt.mockResolvedValueOnce(content).mockResolvedValueOnce(ordinary);
				expect(await sendMessage(chat, { text })).toBe(true);
				expect(encrypt.mock.calls[0][6]).toBeUndefined();
				expect(encrypt.mock.calls[1][2]).toMatchObject({ body: text, filename: 'last.txt' });
				expect(encrypt.mock.calls[1][6]).toEqual({ replyTo: '$root' });
				expect(requests()[1]).toMatchObject({ matrixMediaId: 'last', message: { content: ordinary } });
			});

			it.each([
				'multiple',
				'hidden',
				'unsent',
				'wrong room',
				'missing',
				'changed event',
				'locked',
				'clear',
				'different thread',
				'different root',
				'downgrade',
			])('keeps the selection and stops instead of sending a plain or implicit reply: %s', async (reason) => {
				const thread = reason === 'different thread' || reason === 'different root';
				const { chat, clear } = thread ? threadChat() : setup(reason !== 'downgrade');
				if (thread) Object.assign(chat, { tmid: root._id });
				const invalid = thread
					? {
							...reply,
							tmid: reason === 'different thread' ? 'elsewhere' : root._id,
							content: { ...sealed, 'm.relates_to': { ...relation, event_id: reason === 'different root' ? '$elsewhere' : '$root' } },
						}
					: {
							...root,
							...(reason === 'wrong room' && { rid: 'elsewhere' }),
							...(reason === 'unsent' && { temp: true }),
							...(reason === 'locked' && { e2e: 'pending' as const }),
							...(reason === 'clear' && { content: undefined, t: undefined }),
						};
				select(chat, invalid, ...(reason === 'multiple' ? [reply] : []));
				const current = {
					...invalid,
					...(reason === 'hidden' && { _hidden: true }),
					...(reason === 'changed event' && { federation: { ...reply.federation } }),
				};
				mockedGetMessage.mockImplementation((mid) => {
					if (reason === 'missing') return undefined;
					return mid === invalid._id ? current : root;
				});
				jest.mocked(chat.data.findMessageByID).mockResolvedValue(reason === 'missing' ? null : current);
				if (reason === 'downgrade') mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
				encrypt.mockResolvedValue(thread ? sealed : content);
				expect(await sendMessage(chat, { text })).toBe(false);
				expect(mockedDispatchToastMessage).toHaveBeenCalledWith({
					type: 'error',
					message: reason === 'multiple' ? 'Federation_Matrix_Quote_single' : 'Federation_Matrix_Quote_unavailable',
				});
				expect(encrypt).not.toHaveBeenCalled();
				expect(requests()).toEqual([]);
				expect(chat.composer?.dismissAllQuotedMessages).not.toHaveBeenCalled();
				expect(clear).not.toHaveBeenCalled();
			});

			it('does not silently drop a quote dismissed during room resolution', async () => {
				const { chat, clear } = setup();
				select(chat, root);
				mockedPost.mockImplementationOnce(async () => {
					select(chat);
					return { success: true, result: info } as never;
				});
				encrypt.mockResolvedValue(content);
				expect(await sendMessage(chat, { text })).toBe(false);
				expect(requests()).toEqual([]);
				expect(clear).not.toHaveBeenCalled();
			});

			it('keeps clear Matrix quoting on the ordinary permalink path', async () => {
				const { chat } = setup(false);
				select(chat, createFakeMessage({ _id: 'clear', rid }));
				mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
				expect(await sendMessage(chat, { text })).toBe(true);
				expect(delivery.send).toHaveBeenCalledWith(
					expect.objectContaining({ msg: `[ ](https://rc.invalid/?msg=clear)\n${text}` }),
					undefined,
				);
				expect(encrypt).not.toHaveBeenCalled();
			});

			it('does not post if the quoted event disappears during encryption', async () => {
				const { chat, clear } = setup();
				select(chat, root);
				encrypt.mockImplementationOnce(async () => {
					mockedGetMessage.mockReturnValue(undefined);
					return ordinary;
				});
				expect(await sendMessage(chat, { text })).toBe(false);
				expect(encrypt.mock.calls[0][6]).toEqual({ replyTo: '$root' });
				expect(requests()).toEqual([]);
				expect(clear).not.toHaveBeenCalled();
			});
		});

		it.each([true, false])('posts only ciphertext with the correct root and broadcast choice %s', async (tshow) => {
			const { chat, clear } = threadChat();
			expect(await sendMessage(chat, { ...input, tshow })).toBe(true);
			expect(requests()).toEqual([
				expect.objectContaining({
					message: { _id: expect.any(String), rid, t: 'e2e', e2e: 'pending', tmid: root._id, ...(tshow && { tshow }), content: sealed },
				}),
			]);
			expect(JSON.stringify(mockedPost.mock.calls)).not.toContain(input.text);
			expect(clear).toHaveBeenCalledTimes(1);
		});

		it('targets the latest valid cached reply for fallback without moving the root', async () => {
			const { chat } = threadChat();
			const key = roomsQueryKeys.threadMessages(rid, root._id);
			const reply = { ...root, _id: 'reply', tmid: root._id, content: sealed, federation: { eventId: '$latest', sender: peers[1] } };
			const other = { ...reply, _id: 'other', tmid: 'different', federation: { ...reply.federation, eventId: '$wrong' } };
			queryClient.setQueryData(key, { pages: [{ items: [reply, other] }], pageParams: [0] });
			const latest = { ...relation, 'm.in_reply_to': { event_id: '$latest' } };
			encrypt.mockResolvedValueOnce({ ...content, 'm.relates_to': latest });
			try {
				expect(await sendMessage(chat, input)).toBe(true);
				expect(encrypt.mock.calls[0][6]).toEqual({ thread: '$root', previous: '$latest' });
				expect(requests()[0]).toMatchObject({ message: { tmid: root._id, content: { 'm.relates_to': latest } } });
			} finally {
				queryClient.removeQueries({ queryKey: key, exact: true });
			}
		});

		it('keeps the file, caption and thread together on the encrypted media path', async () => {
			const { chat } = threadChat();
			const upload = { id: 'media', file: new File(['secret'], 'private.txt'), matrix: { voice: false }, percentage: 100 };
			const remove = jest.fn();
			if (!chat.composer) throw new Error('Expected composer');
			Object.assign(chat.composer.uploads, {
				get: () => [upload],
				getProcessingUploads: () => false,
				setProcessingUploads: jest.fn(),
				removeUpload: remove,
			});
			jest.mocked(MatrixMedia.prepareMatrixMedia).mockResolvedValueOnce({
				msgtype: 'm.file',
				body: upload.file.name,
				filename: upload.file.name,
				file: { url: 'mxc://matrix.test/media-id' },
			} as MatrixMediaContent);
			expect(await sendMessage(chat, input)).toBe(true);
			expect(requests()[0]).toMatchObject({ matrixMediaId: 'media-id', message: { tmid: root._id, tshow: true, content: sealed } });
			expect(encrypt.mock.calls[0][2]).toMatchObject({ body: input.text, filename: upload.file.name });
			expect(JSON.stringify(mockedPost.mock.calls)).not.toMatch(/private|secret/);
			expect(remove).toHaveBeenCalledWith(upload.id);
		});

		it('edits the reply by its own event ID, not the root', async () => {
			const { chat } = threadChat();
			const edit = { rel_type: 'm.replace', event_id: '$reply' };
			const original = {
				...root,
				_id: 'reply',
				u: { _id: 'john.doe', username: 'john' },
				msg: 'first',
				tmid: root._id,
				content: sealed,
				federation: { eventId: edit.event_id, sender: info.userId },
			};
			encrypt.mockResolvedValueOnce({ ...content, 'm.relates_to': edit });
			jest.mocked(chat.data.findMessageByID).mockImplementation(async (mid) => (mid === original._id ? original : root));
			Object.assign(chat.data, { canUpdateMessage: jest.fn().mockResolvedValue(true) });
			Object.assign(chat.currentEditingMessage, { getMID: () => original._id, stop: jest.fn() });
			expect(await sendMessage(chat, input)).toBe(true);
			expect(requests()[0]).toMatchObject({ message: { content: { 'm.relates_to': edit } } });
			expect(requests()[0]).not.toHaveProperty('message.tmid');
			expect(mockedProcessMessageEditing).not.toHaveBeenCalled();
		});

		it('rejects a root changed during encryption without clearing the draft', async () => {
			const { chat, clear } = threadChat();
			encrypt.mockImplementationOnce(async () => {
				mockedGetMessage.mockReturnValue({ ...root, federation: { eventId: '$changed', sender: peers[1] } });
				return sealed;
			});
			expect(await sendMessage(chat, input)).toBe(false);
			expect(encrypt).toHaveBeenCalled();
			expect(requests()).toEqual([]);
			expect(clear).not.toHaveBeenCalled();
		});

		it('does not fall back to a clear send when the root is encrypted but the room marker is stale', async () => {
			const { chat, clear } = threadChat(false);
			mockedPost.mockResolvedValueOnce({ success: true, result: { ...info, encryption: null } } as never);
			expect(await sendMessage(chat, input)).toBe(false);
			expect(delivery.prepare).not.toHaveBeenCalled();
			expect(requests()).toEqual([]);
			expect(clear).not.toHaveBeenCalled();
		});

		it.each([{ rid: 'wrong' }, { tmid: 'nested' }, { _hidden: true }, { temp: true }, { federation: undefined }])(
			'refuses unsupported root %# without invoking a clear send',
			async (change) => {
				const { chat, clear } = threadChat();
				const invalid = { ...root, ...change };
				mockedGetMessage.mockReturnValue(invalid);
				jest.mocked(chat.data.findMessageByID).mockResolvedValue(invalid);
				expect(await sendMessage(chat, input)).toBe(false);
				expect(encrypt).not.toHaveBeenCalled();
				expect(delivery.prepare).not.toHaveBeenCalled();
				expect(clear).not.toHaveBeenCalled();
			},
		);
	});

	it.each(['slash', 'edit', 'upload', 'thread'])('refuses %s before invoking clear or native handlers', async (action) => {
		const { chat, clear } = setup(false);
		mockedPost.mockResolvedValueOnce({ success: true, result: info } as never);
		if (action === 'edit') chat.currentEditingMessage.getMID = () => 'old';
		if (action === 'upload' && chat.composer) chat.composer.uploads.get = () => [{ id: 'file' }] as never;
		const sent = await sendMessage(chat, {
			text: action === 'slash' ? '/help private' : 'private',
			isSlashCommandAllowed: true,
			tmid: action === 'thread' ? 'parent' : undefined,
		});
		expect(sent).toBe(false);
		expect(mockedPost.mock.calls).toEqual([['/v1/federation.e2ee', { rid, deviceId, op: 'info', body: {} }]]);
		expect(mockedProcessSlashCommand).not.toHaveBeenCalled();
		expect(mockedProcessMessageEditing).not.toHaveBeenCalled();
		expect(mockedProcessMessageUploads).not.toHaveBeenCalled();
		expect(delivery.prepare).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
	});
});
