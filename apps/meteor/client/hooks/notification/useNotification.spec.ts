import type { INotificationDesktop } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { ToastMessagesContext } from '@rocket.chat/ui-contexts';
import { renderHook } from '@testing-library/react';
import { createElement } from 'react';

import { createFakeRoom, createFakeSubscription } from '../../../tests/mocks/data';
import { onClientMessageReceived } from '../../lib/onClientMessageReceived';
import { openNotifications } from '../../lib/openNotifications';
import { sdk } from '../../lib/SDKClient';
import { Rooms, Subscriptions } from '../../stores';
import { useNotification } from './useNotification';
import { useNotificationAllowed } from './useNotificationAllowed';

jest.mock('./useNotificationAllowed', () => ({
	useNotificationAllowed: jest.fn(),
}));

const mockResolveRoom = jest.fn();

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	...jest.requireActual('@rocket.chat/e2ee-matrix/MatrixRoom'),
	resolveMatrixRoom: (...args: unknown[]) => mockResolveRoom(...args),
}));

jest.mock('../../lib/onClientMessageReceived', () => ({
	onClientMessageReceived: jest.fn(),
}));

jest.mock('../../lib/SDKClient', () => ({
	sdk: {
		rest: {
			post: jest.fn(),
		},
	},
}));

jest.mock('../../lib/getUserAvatarURL', () => ({
	getUserAvatarURL: jest.fn(),
}));

type NotificationEventListener = (event: { response: string }) => unknown;

class MockNotification {
	static permission: NotificationPermission = 'granted';

	static listenersByInstance: NotificationEventListener[] = [];

	static instances: MockNotification[] = [];

	title: string;

	options: NotificationOptions | undefined;

	onclick: (() => void) | null = null;

	constructor(title: string, options?: NotificationOptions) {
		this.title = title;
		this.options = options;
		MockNotification.instances.push(this);
	}

	close = jest.fn();

	addEventListener(type: 'reply', listener: NotificationEventListener): void {
		if (type === 'reply') {
			MockNotification.listenersByInstance.push(listener);
		}
	}
}

const buildPayload = (tmid?: string, duration?: number, type: 'c' | 'p' = 'c'): INotificationDesktop => ({
	title: 'title',
	text: 'text',
	...(duration !== undefined && { duration }),
	payload: {
		_id: 'msgId',
		rid: 'roomId',
		...(tmid && { tmid }),
		sender: { _id: 'senderId', username: 'sender' },
		type,
		name: 'roomName',
		message: { msg: 'text' },
		audioNotificationValue: 'default',
	},
});

describe('useNotification', () => {
	const originalNotification = window.Notification;

	beforeEach(() => {
		jest.clearAllMocks();
		MockNotification.listenersByInstance = [];
		MockNotification.instances = [];
		(window as any).Notification = MockNotification;
		(useNotificationAllowed as jest.MockedFunction<typeof useNotificationAllowed>).mockReturnValue(true);
		(onClientMessageReceived as jest.MockedFunction<typeof onClientMessageReceived>).mockImplementation((message: any) =>
			Promise.resolve(message),
		);
	});

	afterAll(() => {
		(window as any).Notification = originalNotification;
	});

	it.each(['d', 'p'] as const)('never sends a quick reply in clear when a Matrix %s replaces the original room state', async (type) => {
		const { result } = renderHook(() => useNotification(), { wrapper: mockAppRoot().build() });
		mockResolveRoom.mockResolvedValue({ encryption: {} });
		await result.current(buildPayload());
		Rooms.state.store(createFakeRoom({ _id: 'roomId', t: type, federated: true }));
		try {
			const [reply] = MockNotification.listenersByInstance;
			await reply({ response: 'private' });
			expect(sdk.rest.post).not.toHaveBeenCalled();
			await result.current(buildPayload());
			expect(MockNotification.instances.at(-1)?.options).toMatchObject({ canReply: false });
		} finally {
			Rooms.state.delete('roomId');
		}
	});

	it('accepts a quick reply in a private federated room the server confirms has no encryption', async () => {
		const dispatchToast = jest.fn();
		const { result } = renderHook(() => useNotification(), {
			wrapper: mockAppRoot()
				.wrap((children) => createElement(ToastMessagesContext.Provider, { value: { dispatch: dispatchToast } }, children))
				.build(),
		});
		mockResolveRoom.mockResolvedValue(undefined);
		Rooms.state.store(createFakeRoom({ _id: 'roomId', t: 'p', federated: true }));
		try {
			await result.current(buildPayload());
			expect(MockNotification.instances.at(-1)?.options).toMatchObject({ canReply: true });
			mockResolveRoom.mockResolvedValueOnce({ encryption: {} });
			const [reply] = MockNotification.listenersByInstance;
			await reply({ response: 'encrypted since' });
			expect(sdk.rest.post).not.toHaveBeenCalled();
			expect(dispatchToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', message: 'encrypted since' }));
			await reply({ response: 'hello' });
			expect(sdk.rest.post).toHaveBeenCalledTimes(1);
		} finally {
			Rooms.state.delete('roomId');
		}
	});

	it('does not send a quick reply when a private channel is not loaded', async () => {
		const { result } = renderHook(() => useNotification(), { wrapper: mockAppRoot().build() });
		await result.current(buildPayload(undefined, undefined, 'p'));
		await MockNotification.listenersByInstance[0]({ response: 'private' });
		expect(sdk.rest.post).not.toHaveBeenCalled();
		expect(MockNotification.instances[0].options).toMatchObject({ canReply: false });
	});

	describe('auto-close timer', () => {
		beforeEach(() => {
			jest.useFakeTimers();
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it('does not schedule an auto-close timer when the server does not provide a duration', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			const [instance] = MockNotification.instances;
			jest.advanceTimersByTime(60_000);

			expect(instance.close).not.toHaveBeenCalled();
		});

		it('honours a server-provided duration and closes the notification after it elapses', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload(undefined, 5));

			const [instance] = MockNotification.instances;

			jest.advanceTimersByTime(4_999);
			expect(instance.close).not.toHaveBeenCalled();

			jest.advanceTimersByTime(1);
			expect(instance.close).toHaveBeenCalledTimes(1);
		});

		it('leaves a notification without a duration open indefinitely, so a late quick reply can still reach it', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			const [instance] = MockNotification.instances;

			// Desktop clients keep such a notification actionable (a Windows Action
			// Center card stays repliable), so the client must not declare it over.
			jest.advanceTimersByTime(10 * 60_000);

			expect(instance.close).not.toHaveBeenCalled();
			expect(jest.getTimerCount()).toBe(0);

			const [replyListener] = MockNotification.listenersByInstance;
			await replyListener({ response: 'late reply' });

			expect(jest.mocked(sdk.rest.post)).toHaveBeenCalledWith('/v1/chat.sendMessage', {
				message: expect.objectContaining({ rid: 'roomId', msg: 'late reply' }),
			});
		});

		it('honours a notification that requires interaction even when the preference is disabled', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().withUserPreference('desktopNotificationRequireInteraction', false).build(),
			});

			await result.current({ ...buildPayload(undefined, 5), requireInteraction: true });

			const [instance] = MockNotification.instances;
			expect(instance.options?.requireInteraction).toBe(true);

			jest.advanceTimersByTime(60_000);

			expect(instance.close).not.toHaveBeenCalled();
		});

		it('does not schedule an auto-close timer when requireInteraction is set, even with a duration', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().withUserPreference('desktopNotificationRequireInteraction', true).build(),
			});

			await result.current(buildPayload(undefined, 5));

			const [instance] = MockNotification.instances;
			jest.advanceTimersByTime(60_000);

			expect(instance.close).not.toHaveBeenCalled();
		});
	});

	describe('open notifications', () => {
		it('leaves a conference ring open when its room is read', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});
			const payload = buildPayload();

			await result.current({ ...payload, payload: { ...payload.payload, conferenceId: 'conferenceId' } });
			await result.current(payload);
			openNotifications.closeReadNotifications({ rid: 'roomId', alert: false, unread: 0, tunread: [] });

			const [ring, message] = MockNotification.instances;
			expect(ring.close).not.toHaveBeenCalled();
			expect(message.close).toHaveBeenCalledTimes(1);
		});

		it('does not show a notification for a room read while the message was being prepared', async () => {
			Subscriptions.state.store(createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: new Date('2026-01-01T10:00:00Z') }));
			(onClientMessageReceived as jest.MockedFunction<typeof onClientMessageReceived>).mockImplementation(async (message: any) => {
				Subscriptions.state.store(createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: new Date('2026-01-01T10:05:00Z') }));
				return message;
			});
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			expect(MockNotification.instances).toHaveLength(0);
			Subscriptions.state.replaceAll([]);
		});

		it('does not show a notification for a room read for the first time while the message was being prepared', async () => {
			Subscriptions.state.store(createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: undefined }));
			(onClientMessageReceived as jest.MockedFunction<typeof onClientMessageReceived>).mockImplementation(async (message: any) => {
				Subscriptions.state.store(createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: new Date('2026-01-01T10:05:00Z') }));
				return message;
			});
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			expect(MockNotification.instances).toHaveLength(0);
			Subscriptions.state.replaceAll([]);
		});

		it('does not show a notification for a room left while the message was being prepared', async () => {
			Subscriptions.state.store(createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: new Date('2026-01-01T10:00:00Z') }));
			(onClientMessageReceived as jest.MockedFunction<typeof onClientMessageReceived>).mockImplementation(async (message: any) => {
				Subscriptions.state.replaceAll([]);
				return message;
			});
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			expect(MockNotification.instances).toHaveLength(0);
		});

		it('shows a notification whose subscription arrives while the message is being prepared', async () => {
			(onClientMessageReceived as jest.MockedFunction<typeof onClientMessageReceived>).mockImplementation(async (message: any) => {
				Subscriptions.state.store(createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: new Date('2026-01-01T10:05:00Z') }));
				return message;
			});
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			expect(MockNotification.instances).toHaveLength(1);
			Subscriptions.state.replaceAll([]);
		});

		it('shows a thread notification when its room is read but the thread stays unread', async () => {
			Subscriptions.state.store(createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: new Date('2026-01-01T10:00:00Z') }));
			(onClientMessageReceived as jest.MockedFunction<typeof onClientMessageReceived>).mockImplementation(async (message: any) => {
				Subscriptions.state.store(
					createFakeSubscription({ _id: 'subId', rid: 'roomId', ls: new Date('2026-01-01T10:05:00Z'), tunread: ['threadId'] }),
				);
				return message;
			});
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload('threadId'));

			expect(MockNotification.instances).toHaveLength(1);
			Subscriptions.state.replaceAll([]);
		});

		it('does not show a notification prepared before the user changed', async () => {
			(onClientMessageReceived as jest.MockedFunction<typeof onClientMessageReceived>).mockImplementation(async (message: any) => {
				openNotifications.closeAll();
				return message;
			});
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			expect(MockNotification.instances).toHaveLength(0);
		});
	});

	describe('replacing notifications', () => {
		const getTags = async (...payloads: Partial<INotificationDesktop['payload']>[]) => {
			const { result } = renderHook(() => useNotification(), { wrapper: mockAppRoot().build() });
			const notification = buildPayload();

			for await (const payload of payloads) {
				await result.current({ ...notification, payload: { ...notification.payload, ...payload } });
			}

			return MockNotification.instances.map(({ options }) => options?.tag);
		};

		const userB = { _id: 'userB', username: 'user.b' };
		const userC = { _id: 'userC', username: 'user.c' };

		it('keeps notifications from different users about the same message apart', async () => {
			const [first, second] = await getTags({ sender: userB }, { sender: userC });

			expect(first).toBeTruthy();
			expect(second).toBeTruthy();
			expect(first).not.toBe(second);
		});

		it('replaces the notification when the same user triggers another one for the same message', async () => {
			const [first, second] = await getTags({ sender: userB }, { sender: userB });

			expect(first).toBeTruthy();
			expect(second).toBe(first);
		});

		it('keeps a single notification per conference, whoever rings', async () => {
			const call = { _id: 'callId', conferenceId: 'callId' };

			expect(await getTags({ ...call, sender: userB }, { ...call, sender: userC })).toEqual(['callId', 'callId']);
		});

		it('does not group notifications that have no message id', async () => {
			expect(await getTags({ _id: '', sender: userB })).toEqual(['']);
		});
	});

	describe('quick reply', () => {
		it('includes tmid in the sendMessage payload when the notification is for a thread message', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload('threadId'));

			const [replyListener] = MockNotification.listenersByInstance;
			await replyListener({ response: 'reply text' });

			expect(jest.mocked(sdk.rest.post)).toHaveBeenCalledWith('/v1/chat.sendMessage', {
				message: { _id: expect.any(String), rid: 'roomId', msg: 'reply text', tmid: 'threadId' },
			});
		});

		it('does not include tmid in the sendMessage payload when the notification is for a room message', async () => {
			const { result } = renderHook(() => useNotification(), {
				wrapper: mockAppRoot().build(),
			});

			await result.current(buildPayload());

			const [replyListener] = MockNotification.listenersByInstance;
			await replyListener({ response: 'reply text' });

			expect(jest.mocked(sdk.rest.post)).toHaveBeenCalledWith('/v1/chat.sendMessage', {
				message: { _id: expect.any(String), rid: 'roomId', msg: 'reply text' },
			});
		});
	});
});
