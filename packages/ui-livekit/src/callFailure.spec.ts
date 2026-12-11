import { WindowFailure } from '@rocket.chat/ui-conference/window';
import { ConnectionError, DisconnectReason } from 'livekit-client';

import { failureForConnectError, failureForCredentialsError, failureForDisconnect } from './callFailure.js';

describe('credentials the server did not hand over', () => {
	it.each(['error-videoconf-livekit-not-licensed', 'error-videoconf-livekit-not-configured'])(
		'means calls are unavailable when the answer is %s',
		(error) => {
			expect(failureForCredentialsError({ success: false, error })).toBe(WindowFailure.CallsUnavailable);
		},
	);

	it.each([
		{ success: false, error: 'error-videoconf-invalid-call' },
		{ success: false, error: 'You are not allowed to do this', errorType: 'error-forbidden' },
	])('means the join was refused when the answer is about the call', (error) => {
		expect(failureForCredentialsError(error)).toBe(WindowFailure.JoinRefused);
	});

	it.each([{ success: false, error: 'error-videoconf-livekit-token-failed' }, new Error('Failed to fetch'), undefined])(
		'is worth another try for anything else',
		(error) => {
			expect(failureForCredentialsError(error)).toBe(WindowFailure.MediaUnreachable);
		},
	);
});

describe('a call that could not be connected to', () => {
	it('is unreachable', () => {
		expect(failureForConnectError(ConnectionError.serverUnreachable('could not establish signal connection'))).toBe(
			WindowFailure.MediaUnreachable,
		);
	});

	it('is nothing to report when this window cancelled the attempt', () => {
		expect(failureForConnectError(ConnectionError.cancelled('Connection attempt aborted'))).toBeUndefined();
	});
});

describe('a call that disconnected', () => {
	it.each([
		[DisconnectReason.DUPLICATE_IDENTITY, WindowFailure.JoinedElsewhere],
		[DisconnectReason.PARTICIPANT_REMOVED, WindowFailure.Removed],
		[DisconnectReason.ROOM_DELETED, WindowFailure.CallEnded],
		[DisconnectReason.ROOM_CLOSED, WindowFailure.CallEnded],
		[DisconnectReason.SERVER_SHUTDOWN, WindowFailure.ConnectionLost],
		[DisconnectReason.SIGNAL_CLOSE, WindowFailure.ConnectionLost],
		[undefined, WindowFailure.ConnectionLost],
	] as const)('maps %s to %s once it had connected', (reason, expected) => {
		expect(failureForDisconnect(reason, true)).toBe(expected);
	});

	it('is unreachable when it never connected', () => {
		expect(failureForDisconnect(DisconnectReason.JOIN_FAILURE, false)).toBe(WindowFailure.MediaUnreachable);
	});

	it('is nothing to report when this window disconnected itself', () => {
		expect(failureForDisconnect(DisconnectReason.CLIENT_INITIATED, true)).toBeUndefined();
	});
});
