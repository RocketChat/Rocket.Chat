import type { Keys as IconName } from '@rocket.chat/icons';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

/** Why a call window has no call to show, when the reader did not ask it to stop. */
export enum WindowFailure {
	/** The request to create the call, or to enter the one just created, got no answer. */
	StartFailed = 'start-failed',
	/** The server answered the start with a no: the room is not this reader's to call in, or it has no calls to offer. */
	StartRefused = 'start-refused',
	/** The server answered the join with a no: the call is over, or no longer this reader's. */
	JoinRefused = 'join-refused',
	/** The call could not be reached, before it ever connected. */
	MediaUnreachable = 'media-unreachable',
	/** The workspace cannot run calls right now, whoever asks. */
	CallsUnavailable = 'calls-unavailable',
	/** The call was up and the connection to it went. */
	ConnectionLost = 'connection-lost',
	/** The same person joined from somewhere else, which is where the call is now. */
	JoinedElsewhere = 'joined-elsewhere',
	Removed = 'removed',
	CallEnded = 'call-ended',
}

type WindowFailureState = {
	icon: IconName;
	/** `warning` where the call is still there to go back to. */
	variation: 'warning' | 'danger';
	title: TranslationKey;
	subtitle?: TranslationKey;
	/** What trying again is called, where trying again can work. */
	retry?: TranslationKey;
};

/** What the window says about each failure. */
export const windowFailures: Record<WindowFailure, WindowFailureState> = {
	[WindowFailure.StartFailed]: {
		icon: 'warning',
		variation: 'warning',
		title: 'Call_start_failed',
		subtitle: 'Call_start_failed_description',
		retry: 'Try_again',
	},
	[WindowFailure.StartRefused]: {
		icon: 'circle-exclamation',
		variation: 'danger',
		title: 'Call_start_failed',
		subtitle: 'Call_start_refused_description',
	},
	[WindowFailure.JoinRefused]: {
		icon: 'circle-exclamation',
		variation: 'danger',
		title: 'Call_join_refused',
		subtitle: 'Call_join_refused_description',
	},
	[WindowFailure.MediaUnreachable]: {
		icon: 'warning',
		variation: 'warning',
		title: 'Call_connection_failed',
		subtitle: 'Call_connection_failed_description',
		retry: 'Try_again',
	},
	[WindowFailure.CallsUnavailable]: {
		icon: 'ban',
		variation: 'danger',
		title: 'Call_unavailable_in_workspace',
		subtitle: 'Call_unavailable_in_workspace_description',
	},
	[WindowFailure.ConnectionLost]: {
		icon: 'warning',
		variation: 'warning',
		title: 'Call_connection_lost',
		subtitle: 'Call_connection_lost_description',
		retry: 'Rejoin',
	},
	[WindowFailure.JoinedElsewhere]: {
		icon: 'desktop',
		variation: 'warning',
		title: 'Call_joined_elsewhere',
		subtitle: 'Call_joined_elsewhere_description',
		retry: 'Rejoin_here',
	},
	[WindowFailure.Removed]: { icon: 'ban', variation: 'danger', title: 'Call_removed' },
	[WindowFailure.CallEnded]: { icon: 'phone-off', variation: 'danger', title: 'Call_ended' },
};
