import { WindowFailure } from '@rocket.chat/ui-conference/window';
import { ConnectionError, ConnectionErrorReason, DisconnectReason } from 'livekit-client';

/** The answers that hold for everyone in the workspace, so asking again changes nothing. */
const UNAVAILABLE_ERRORS = ['error-videoconf-livekit-not-licensed', 'error-videoconf-livekit-not-configured'];

/** The answers about this call: it is over, or it is not this reader's. */
const REFUSED_ERRORS = ['error-videoconf-invalid-call', 'error-forbidden'];

const answers = (error: unknown, codes: string[]): boolean => {
	if (typeof error !== 'object' || error === null) {
		return false;
	}

	const given = ['error' in error ? error.error : undefined, 'errorType' in error ? error.errorType : undefined];

	return given.some((code) => typeof code === 'string' && codes.includes(code));
};

/** Why the server handed over no credentials for the call. */
export const failureForCredentialsError = (error: unknown): WindowFailure => {
	if (answers(error, UNAVAILABLE_ERRORS)) {
		return WindowFailure.CallsUnavailable;
	}

	return answers(error, REFUSED_ERRORS) ? WindowFailure.JoinRefused : WindowFailure.MediaUnreachable;
};

/** Why the call could not be connected to. Nothing for an attempt this window gave up itself. */
export const failureForConnectError = (error: unknown): WindowFailure | undefined => {
	if (error instanceof ConnectionError && error.reason === ConnectionErrorReason.Cancelled) {
		return undefined;
	}

	return WindowFailure.MediaUnreachable;
};

/** Why the call disconnected. Nothing for a disconnect this window asked for, as leaving the page is. */
export const failureForDisconnect = (reason: DisconnectReason | undefined, wasConnected: boolean): WindowFailure | undefined => {
	switch (reason) {
		case DisconnectReason.CLIENT_INITIATED:
			return undefined;
		case DisconnectReason.DUPLICATE_IDENTITY:
			return WindowFailure.JoinedElsewhere;
		case DisconnectReason.PARTICIPANT_REMOVED:
			return WindowFailure.Removed;
		case DisconnectReason.ROOM_DELETED:
		case DisconnectReason.ROOM_CLOSED:
			return WindowFailure.CallEnded;
		default:
			return wasConnected ? WindowFailure.ConnectionLost : WindowFailure.MediaUnreachable;
	}
};
