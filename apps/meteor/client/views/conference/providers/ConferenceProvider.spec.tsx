import { mockAppRoot } from '@rocket.chat/mock-providers';
import { WindowFailure, useConference } from '@rocket.chat/ui-conference/window';
import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import type { EmbeddedCallProviderProps } from '../../../lib/videoConference/embeddedCallProviders';
import { embeddedCallProviders } from '../../../lib/videoConference/embeddedCallProviders';
import { closeCallWindow, tellOpenerCallHolder } from '../lib/callWindow';
import ConferenceProvider from './ConferenceProvider';

// The product's room, which this provider only hands on as a node.
jest.mock('../ConferenceChat', () => () => null);
jest.mock('../../../lib/e2ee/rocketchat.e2e', () => ({ e2e: { decryptMessage: jest.fn() } }));
jest.mock('../lib/callWindow', () => ({
	...jest.requireActual('../lib/callWindow'),
	closeCallWindow: jest.fn(),
	tellOpenerCallHolder: jest.fn(),
}));

const callId = 'call-id';

/** The call as the provider running it was last told to run it. */
let call: EmbeddedCallProviderProps;

embeddedCallProviders.register('embedded-test', (props) => {
	call = props;
	return <>{props.children}</>;
});

const info = {
	_id: callId,
	type: 'videoconference',
	rid: 'room-id',
	title: '',
	providerName: 'embedded-test',
	createdBy: { _id: 'someone-else', username: 'someone.else', name: 'Someone Else' },
	users: [],
	messages: { started: 'some-msg-id' },
	capabilities: { mic: true, cam: true },
	chatAccess: { rid: 'room-id', name: 'general', type: 'c', membersWithoutAccess: [], canInvite: true },
} as any;

const Session = () => {
	const { session, actions } = useConference();

	return (
		<>
			<output>{session.joined ? 'in the call' : (session.dropped ?? 'not joined')}</output>
			<button onClick={() => actions.join({ mic: true, cam: false }, '', false)}>join</button>
			<button onClick={session.rejoin}>rejoin</button>
		</>
	);
};

const join = jest.fn(() => ({ url: '', providerName: 'embedded-test' }) as any);
const leave = jest.fn(() => ({}) as any);

const renderJoined = async () => {
	render(
		<ConferenceProvider callId={callId}>
			<Session />
		</ConferenceProvider>,
		{
			wrapper: mockAppRoot()
				.withJohnDoe()
				.withEndpoint('GET', '/v1/video-conference.info', () => info)
				.withEndpoint('POST', '/v1/video-conference.join', join)
				.withEndpoint('POST', '/v1/video-conference.leave', leave)
				.withEndpoint('POST', '/v1/video-conference.heartbeat', () => ({}) as any)
				.build(),
		},
	);

	await waitFor(() => expect(call).toBeDefined());
	await userEvent.click(screen.getByRole('button', { name: 'join' }));
	await waitFor(() => expect(call.connect).toBe(true));
};

const fail = (failure: WindowFailure) => act(() => call.onFailed(failure));

const hidePage = () =>
	act(() => {
		window.dispatchEvent(new Event('pagehide'));
	});

beforeEach(() => {
	jest.clearAllMocks();
});

it('keeps the window open on a call that stopped, holding no session and saying why', async () => {
	await renderJoined();

	fail(WindowFailure.ConnectionLost);

	await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('connection-lost'));
	expect(call.connect).toBe(false);
	expect(closeCallWindow).not.toHaveBeenCalled();
});

// They may be back in a moment: a leave reported here could end a call they are alone in while they retry.
it('does not report a call that stopped as the reader leaving', async () => {
	await renderJoined();

	fail(WindowFailure.MediaUnreachable);

	await waitFor(() => expect(call.connect).toBe(false));
	expect(leave).not.toHaveBeenCalled();
});

it('joins again with the devices as they were', async () => {
	await renderJoined();
	fail(WindowFailure.ConnectionLost);
	await waitFor(() => expect(call.connect).toBe(false));

	await userEvent.click(screen.getByRole('button', { name: 'rejoin' }));

	await waitFor(() => expect(call.connect).toBe(true));
	expect(join).toHaveBeenLastCalledWith({ callId, state: { mic: true, cam: false } });
	expect(screen.getByRole('status')).toHaveTextContent('in the call');
});

it('closes the window when the reader leaves', async () => {
	await renderJoined();

	act(() => call.onLeft());

	expect(closeCallWindow).toHaveBeenCalled();
	expect(leave).toHaveBeenCalledWith({ callId });
});

// They are still in the call, on the device that took it over.
it('reports no departure from a window that lost the call to another device', async () => {
	await renderJoined();
	fail(WindowFailure.JoinedElsewhere);
	await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('joined-elsewhere'));

	hidePage();

	expect(leave).not.toHaveBeenCalled();
	// The window that opened this one watches it, and would report the leave itself otherwise.
	expect(tellOpenerCallHolder).toHaveBeenCalledWith(callId, true);
});

// Asking for the call back is not having it: the other device holds it until this window is connected again, and
// a rejoin that fails on the way leaves it there.
it('reports no departure while the call is still being taken back', async () => {
	await renderJoined();
	fail(WindowFailure.JoinedElsewhere);
	await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('joined-elsewhere'));

	await userEvent.click(screen.getByRole('button', { name: 'rejoin' }));
	await waitFor(() => expect(call.connect).toBe(true));
	hidePage();

	expect(leave).not.toHaveBeenCalled();
	expect(tellOpenerCallHolder).not.toHaveBeenCalledWith(callId, false);
});

it('has the call back once it is connected to it again, and tells the window that opened it', async () => {
	await renderJoined();
	fail(WindowFailure.JoinedElsewhere);
	await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('joined-elsewhere'));

	await userEvent.click(screen.getByRole('button', { name: 'rejoin' }));
	await waitFor(() => expect(call.connect).toBe(true));
	act(() => call.onConnected());

	expect(tellOpenerCallHolder).toHaveBeenLastCalledWith(callId, false);

	hidePage();

	expect(leave).toHaveBeenCalledWith({ callId });
});
