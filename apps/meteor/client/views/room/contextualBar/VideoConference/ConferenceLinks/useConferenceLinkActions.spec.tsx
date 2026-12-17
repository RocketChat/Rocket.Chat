import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { absoluteUrl } from '../../../../../lib/absoluteUrl';
import type { ConferenceLink } from './ConferenceLink';
import { useConferenceLinkActions } from './useConferenceLinkActions';

const handleOpenCall = jest.fn();

jest.mock('../hooks/useVideoConfOpenCall', () => ({
	useVideoConfOpenCall: () => handleOpenCall,
}));

const writeText = jest.fn(async () => undefined);

const weekly: ConferenceLink = { _id: 'weekly-id', title: 'Weekly sync', url: 'weekly-sync', ongoing: false };
const standup: ConferenceLink = {
	_id: 'standup-id',
	title: 'Daily standup',
	url: 'daily-standup',
	ongoing: true,
	ongoingCallId: 'call-id',
};

const originalRootUrl = absoluteUrl.defaultOptions.rootUrl;

beforeAll(() => {
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

beforeEach(() => {
	absoluteUrl.defaultOptions.rootUrl = 'https://chat.example.com/';
	handleOpenCall.mockClear();
	writeText.mockClear();
});

afterAll(() => {
	absoluteUrl.defaultOptions.rootUrl = originalRootUrl;
});

const renderActions = () => {
	const endpoint = jest.fn(async () => ({}) as any);
	const dispatchToast = jest.fn();

	const view = renderHook(() => useConferenceLinkActions('room-id'), {
		wrapper: mockAppRoot()
			.withJohnDoe()
			.withToastMessageDispatch(dispatchToast)
			.withRouter({
				buildRoutePath: (to) => {
					if (typeof to !== 'object' || !('name' in to)) {
						return '/';
					}

					if (to.name === 'conference-link') {
						return `/conference/r/${to.params?.url}`;
					}

					return to.name === 'conference' ? `/conference/${to.params?.id}` : '/';
				},
			})
			.withEndpoint('POST', '/v1/video-conference.rooms.create', endpoint)
			.withEndpoint('POST', '/v1/video-conference.rooms.rename', endpoint)
			.withEndpoint('POST', '/v1/video-conference.rooms.delete', endpoint)
			.build(),
	});

	return { ...view, endpoint, dispatchToast };
};

describe('onOpen', () => {
	it('opens the call window at the address of the link', () => {
		const { result } = renderActions();

		act(() => result.current.onOpen(weekly));

		expect(handleOpenCall).toHaveBeenCalledTimes(1);
		expect(handleOpenCall).toHaveBeenCalledWith('https://chat.example.com/conference/r/weekly-sync', undefined, undefined);
	});

	// The list can be older than the call: the link's address still reaches the start screen once the call has ended.
	it('opens an ongoing link at its address too, and names its conference so a window already in it is only focused', () => {
		const { result } = renderActions();

		act(() => result.current.onOpen(standup));

		expect(handleOpenCall).toHaveBeenCalledTimes(1);
		expect(handleOpenCall).toHaveBeenCalledWith(
			'https://chat.example.com/conference/r/daily-standup',
			undefined,
			'https://chat.example.com/conference/call-id',
		);
	});

	// A browser refuses a window opened after the click has been left waiting on anything.
	it('opens it without waiting for anything', () => {
		const { result, endpoint } = renderActions();

		result.current.onOpen(weekly);

		expect(handleOpenCall).toHaveBeenCalledTimes(1);
		expect(endpoint).not.toHaveBeenCalled();
	});
});

describe('onCopy', () => {
	it('copies the absolute address of the link', async () => {
		const { result, dispatchToast } = renderActions();

		await act(async () => result.current.onCopy(weekly));

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://chat.example.com/conference/r/weekly-sync'));
		await waitFor(() => expect(dispatchToast).toHaveBeenCalledWith({ type: 'success', message: 'Copied' }));
	});

	it('copies it under a ROOT_URL path prefix', async () => {
		absoluteUrl.defaultOptions.rootUrl = 'https://chat.example.com/support/';
		const { result } = renderActions();

		await act(async () => result.current.onCopy(weekly));

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://chat.example.com/support/conference/r/weekly-sync'));
	});
});

describe('modals', () => {
	it('opens the create modal', async () => {
		const { result, endpoint } = renderActions();

		act(() => result.current.onCreate());

		expect(await screen.findByRole('dialog')).toHaveTextContent('Create_link');
		expect(screen.getByRole('textbox', { name: 'Conference_link_name' })).toHaveValue('');
		expect(endpoint).not.toHaveBeenCalled();
	});

	it("opens the rename modal with the link's title", async () => {
		const { result, endpoint } = renderActions();

		act(() => result.current.onEdit(weekly));

		expect(await screen.findByRole('dialog')).toHaveTextContent('Rename_conference_link');
		expect(screen.getByRole('textbox', { name: 'Conference_link_name' })).toHaveValue('Weekly sync');
		expect(endpoint).not.toHaveBeenCalled();
	});

	it('opens the delete modal for the link, which deletes it once confirmed', async () => {
		const { result, endpoint } = renderActions();

		act(() => result.current.onDelete(standup));

		expect(await screen.findByRole('dialog')).toHaveTextContent('Delete_conference_link');
		expect(endpoint).not.toHaveBeenCalled();

		await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

		await waitFor(() => expect(endpoint).toHaveBeenCalledWith({ conferenceRoomId: 'standup-id' }));
	});

	it('closes the modal it opened', async () => {
		const { result } = renderActions();

		act(() => result.current.onCreate());
		await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
	});
});
