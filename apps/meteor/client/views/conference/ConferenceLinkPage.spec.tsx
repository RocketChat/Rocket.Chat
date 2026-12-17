import type { StreamControllerRef } from '@rocket.chat/mock-providers';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { videoConferenceQueryKeys } from '../../lib/queryKeys';
import ConferenceLinkPage from './ConferenceLinkPage';
import { closeCallWindow } from './lib/callWindow';

jest.mock('./lib/callWindow', () => ({
	...jest.requireActual('./lib/callWindow'),
	closeCallWindow: jest.fn(),
}));

let mockConnected = true;
const navigate = jest.fn();

/**
 * One router for the page, as in the product: `useConfinedNavigation` patches `navigate` on the object it is
 * handed, and the spec reads that same object to see whether the patch is there.
 */
let router: { navigate: typeof navigate; buildRoutePath: (to: unknown) => string };

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useRouter: () => router,
	useConnectionStatus: () => ({ connected: mockConnected, status: mockConnected ? 'connected' : 'waiting' }),
}));

const room = {
	_id: 'link-id',
	rid: 'room-id',
	title: 'Weekly sync',
	url: 'weekly-sync',
	providerName: 'test',
	createdAt: '2026-11-25T10:00:00.000Z',
	createdBy: { _id: 'creator', username: 'creator' },
	_updatedAt: '2026-11-25T10:00:00.000Z',
};

const linkInfo = ({ canStart = true, ongoingCallId, reason }: { canStart?: boolean; ongoingCallId?: string; reason?: string } = {}) =>
	jest.fn(
		async () => ({ room: { ...room, ...(ongoingCallId && { ongoingCallId }) }, canStart, ...(reason && { reason }), success: true }) as any,
	);

const renderPage = ({
	info = linkInfo(),
	type = 'c',
	canRingUsers = true,
	start = jest.fn(async () => ({ data: { type: 'videoconference', callId: 'call-id', rid: 'room-id' }, success: true }) as any),
	join = jest.fn(async () => ({ url: '', providerName: 'test' }) as any),
	capabilities = jest.fn(async () => ({ providerName: 'test', capabilities: {} }) as any),
}: {
	info?: jest.Mock;
	type?: 'c' | 'p' | 'd';
	canRingUsers?: boolean;
	start?: jest.Mock;
	join?: jest.Mock;
	capabilities?: jest.Mock;
} = {}) => {
	const notifyRoom: StreamControllerRef<'notify-room'> = {};
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 }, mutations: { retry: false } } });
	const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

	const builder = mockAppRoot()
		.withJohnDoe()
		.withQueryClient(queryClient)
		.withStream('notify-room', notifyRoom)
		.withEndpoint('GET', '/v1/video-conference.rooms.info', info)
		.withEndpoint('POST', '/v1/video-conference.rooms.start', start)
		.withEndpoint('POST', '/v1/video-conference.join', join)
		.withEndpoint('GET', '/v1/video-conference.capabilities', capabilities)
		.withEndpoint('GET', '/v1/subscriptions.getOne', async () => ({ subscription: { rid: 'room-id', t: type }, success: true }) as any);

	if (canRingUsers) {
		builder.withPermission('videoconf-ring-users');
	}

	const view = render(<ConferenceLinkPage url='weekly-sync' />, { wrapper: builder.build() });

	return { ...view, info, start, join, notifyRoom, invalidate };
};

const readsOfLink = (invalidate: jest.SpyInstance) =>
	invalidate.mock.calls.filter(
		([filters]) => JSON.stringify(filters) === JSON.stringify({ queryKey: videoConferenceQueryKeys.persistentRoom('weekly-sync') }),
	).length;

const failing = (error: string) => jest.fn(() => Promise.reject({ success: false, error }));

beforeEach(() => {
	router = {
		navigate,
		buildRoutePath: (to) =>
			typeof to === 'object' && to !== null && 'params' in to ? `/conference/${(to as { params: { id: string } }).params.id}` : '/home',
	};
	navigate.mockClear();
	jest.mocked(closeCallWindow).mockClear();
	mockConnected = true;
	localStorage.clear();
});

describe('someone who may start it', () => {
	it('shows the start preflight with the name of the link, which cannot be changed', async () => {
		const { info } = renderPage();

		expect(await screen.findByRole('heading', { name: 'Start_a_new_conference' })).toBeInTheDocument();
		expect(screen.getByText('Weekly sync')).toBeInTheDocument();
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
		expect(info).toHaveBeenCalledWith({ url: 'weekly-sync' });
	});

	it('starts the conference of the link, joins it, and moves the window to it', async () => {
		const { start, join } = renderPage();

		await userEvent.click(await screen.findByRole('button', { name: 'Start_call' }));

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ name: 'conference', params: { id: 'call-id' } }, { replace: true }));
		expect(start).toHaveBeenCalledWith({ conferenceRoomId: 'link-id', allowRinging: true });
		expect(join).toHaveBeenCalledWith({ callId: 'call-id', state: expect.any(Object) });
	});

	// The room can hear of the conference before the join answers; moving then would reach the conference without it.
	it('stays on the preflight while its own start joins, even once the room announces the conference', async () => {
		let answerJoin: (value: unknown) => void = () => undefined;
		const join = jest.fn(
			() =>
				new Promise((resolve) => {
					answerJoin = resolve;
				}),
		);
		const info = linkInfo();
		const { notifyRoom } = renderPage({ info, join });
		await waitFor(() => expect(notifyRoom.controller?.has('room-id/videoconf')).toBe(true));

		await userEvent.click(await screen.findByRole('button', { name: 'Start_call' }));
		await waitFor(() => expect(join).toHaveBeenCalled());

		info.mockImplementation(linkInfo({ ongoingCallId: 'call-id' }));
		act(() => notifyRoom.controller?.emit('room-id/videoconf', ['call-id']));
		await waitFor(() => expect(info).toHaveBeenCalledTimes(3));

		expect(navigate).not.toHaveBeenCalled();
		expect(screen.getByRole('button', { name: 'Start_call' })).toBeInTheDocument();

		await act(async () => answerJoin({ url: '', providerName: 'test' }));

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ name: 'conference', params: { id: 'call-id' } }, { replace: true }));
	});

	it('posts one start however many times it is confirmed', async () => {
		const start = jest.fn(() => new Promise(() => undefined));
		renderPage({ start });

		const confirm = await screen.findByRole('button', { name: 'Start_call' });
		await userEvent.click(confirm);
		await userEvent.click(confirm);

		expect(start).toHaveBeenCalledTimes(1);
	});

	it('cancelling closes the call window', async () => {
		renderPage();

		await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

		expect(closeCallWindow).toHaveBeenCalledTimes(1);
	});
});

describe('a link the provider cannot run', () => {
	it('says so, with a way to close the window, instead of a preflight', async () => {
		const { start } = renderPage({ info: linkInfo({ canStart: false, reason: 'error-video-conf-links-not-supported' }) });

		expect(await screen.findByText('error-video-conf-links-not-supported')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Start_call' })).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Close' }));

		expect(closeCallWindow).toHaveBeenCalledTimes(1);
		expect(start).not.toHaveBeenCalled();
	});

	it('still moves to a conference that runs from it', async () => {
		renderPage({ info: linkInfo({ canStart: false, ongoingCallId: 'live-call', reason: 'error-video-conf-links-not-supported' }) });

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ name: 'conference', params: { id: 'live-call' } }, { replace: true }));
		expect(screen.queryByText('error-video-conf-links-not-supported')).not.toBeInTheDocument();
	});
});

describe('ringing', () => {
	it('offers ringing in a direct message to someone who may ring, and sends the choice', async () => {
		const { start } = renderPage({ type: 'd' });

		const ring = await screen.findByRole('checkbox', { name: 'Ring_people' });
		expect(ring).toBeChecked();
		await userEvent.click(ring);
		await userEvent.click(screen.getByRole('button', { name: 'Start_call' }));

		await waitFor(() => expect(start).toHaveBeenCalledWith({ conferenceRoomId: 'link-id', allowRinging: false }));
	});

	it('sends the choice to ring when it is kept', async () => {
		const { start } = renderPage({ type: 'd' });

		expect(await screen.findByRole('checkbox', { name: 'Ring_people' })).toBeChecked();
		await userEvent.click(screen.getByRole('button', { name: 'Start_call' }));

		await waitFor(() => expect(start).toHaveBeenCalledWith({ conferenceRoomId: 'link-id', allowRinging: true }));
	});

	it('offers no ringing in a channel', async () => {
		renderPage({ type: 'c' });

		expect(await screen.findByRole('button', { name: 'Start_call' })).toBeInTheDocument();
		expect(screen.queryByRole('checkbox', { name: 'Ring_people' })).not.toBeInTheDocument();
	});

	it('offers no ringing without the permission', async () => {
		renderPage({ type: 'd', canRingUsers: false });

		expect(await screen.findByRole('button', { name: 'Start_call' })).toBeInTheDocument();
		expect(screen.queryByRole('checkbox', { name: 'Ring_people' })).not.toBeInTheDocument();
	});
});

describe('a link with a live conference', () => {
	it('moves the window to the conference and starts nothing', async () => {
		const { start } = renderPage({ info: linkInfo({ ongoingCallId: 'live-call' }) });

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ name: 'conference', params: { id: 'live-call' } }, { replace: true }));
		expect(screen.queryByRole('button', { name: 'Start_call' })).not.toBeInTheDocument();
		expect(start).not.toHaveBeenCalled();
	});
});

describe('someone who may not start it', () => {
	it('is told it has not started yet, and Close closes the call window', async () => {
		renderPage({ info: linkInfo({ canStart: false }) });

		expect(await screen.findByText('Conference_not_started_yet')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Start_call' })).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(closeCallWindow).toHaveBeenCalledTimes(1);
	});
});

describe("watching the link's room", () => {
	// A conference started elsewhere is known here only through the room's announcement.
	it('reads the link again when its room announces a conference, and once it starts watching', async () => {
		const { notifyRoom, invalidate } = renderPage({ info: linkInfo({ canStart: false }) });

		await waitFor(() => expect(notifyRoom.controller?.has('room-id/videoconf')).toBe(true));
		expect(readsOfLink(invalidate)).toBe(1);

		act(() => notifyRoom.controller?.emit('room-id/videoconf', ['some-call']));
		expect(readsOfLink(invalidate)).toBe(2);
	});

	it('watches again and reads the link again after a reconnect', async () => {
		const { notifyRoom, invalidate, rerender } = renderPage({ info: linkInfo({ canStart: false }) });
		await waitFor(() => expect(notifyRoom.controller?.has('room-id/videoconf')).toBe(true));

		mockConnected = false;
		rerender(<ConferenceLinkPage url='weekly-sync' />);
		expect(notifyRoom.controller?.has('room-id/videoconf')).toBe(false);

		mockConnected = true;
		rerender(<ConferenceLinkPage url='weekly-sync' />);
		expect(notifyRoom.controller?.has('room-id/videoconf')).toBe(true);
		expect(readsOfLink(invalidate)).toBe(2);
	});
});

describe('a link that cannot be read', () => {
	it('says that an unknown address is no link', async () => {
		renderPage({ info: failing('error-invalid-conference-room') });

		expect(await screen.findByText('error-invalid-conference-room')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
	});

	it('shows the unauthorized page for a link in a room the reader cannot see', async () => {
		renderPage({ info: failing('error-not-allowed') });

		expect(await screen.findByText('You_are_not_authorized_to_view_this_page')).toBeInTheDocument();
	});

	it('offers Retry when the link could not be read', async () => {
		// A request that never arrived is asked twice more before the page gives up.
		const offline = new Error('offline');
		const info = jest
			.fn()
			.mockRejectedValueOnce(offline)
			.mockRejectedValueOnce(offline)
			.mockRejectedValueOnce(offline)
			.mockImplementation(linkInfo());
		renderPage({ info });

		await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

		expect(await screen.findByRole('button', { name: 'Start_call' })).toBeInTheDocument();
	});
});

describe('a provider whose capabilities cannot be read', () => {
	it('offers Retry, which reads them again and shows the preflight', async () => {
		const capabilities = jest
			.fn()
			.mockRejectedValueOnce(new Error('offline'))
			.mockImplementation(async () => ({ providerName: 'test', capabilities: {} }));
		renderPage({ capabilities });

		await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

		expect(await screen.findByRole('button', { name: 'Start_call' })).toBeInTheDocument();
		expect(capabilities).toHaveBeenCalledTimes(2);
	});
});

describe('a start that fails', () => {
	it('says why a link cannot be started with this provider', async () => {
		renderPage({ start: failing('error-video-conf-links-not-supported') });

		await userEvent.click(await screen.findByRole('button', { name: 'Start_call' }));

		expect(await screen.findByText('error-video-conf-links-not-supported')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(closeCallWindow).toHaveBeenCalledTimes(1);
	});

	it('offers Retry for any other failure and returns to the preflight', async () => {
		renderPage({ start: failing('error-videoconf-unexpected') });

		await userEvent.click(await screen.findByRole('button', { name: 'Start_call' }));

		expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

		expect(await screen.findByRole('button', { name: 'Start_call' })).toBeInTheDocument();
	});
});
