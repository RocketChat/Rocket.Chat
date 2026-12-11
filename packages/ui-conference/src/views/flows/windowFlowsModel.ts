import { WindowFailure } from '../../lib/windowFailures.js';

export type MediaServer = 'reachable' | 'unreachable' | 'not-configured';

export type FlowCall = {
	id: string;
	name: string;
	/** This user is already in the call from another browser or device. */
	elsewhere?: boolean;
};

export type FlowWindow = {
	/** The browser's name for the window, which is how the application finds it again. */
	name: string;
	/** The call it shows. Absent while it is the preflight of a call that does not exist yet. */
	callId?: string;
	/** What the window calls its call, kept for a call that is gone. */
	callName: string;
	/** The room a new call would be started in. */
	startIn?: string;
	phase: 'preflight' | 'connecting' | 'in-call' | 'failed';
	failure?: WindowFailure;
};

export type FlowState = {
	mediaServer: MediaServer;
	calls: FlowCall[];
	windows: FlowWindow[];
	focused?: string;
	log: string[];
	callsStarted: number;
};

export type FlowAction =
	| { type: 'open'; callId: string }
	| { type: 'start'; room: string }
	| { type: 'confirm'; window: string }
	| { type: 'settle'; window: string }
	| { type: 'fail'; window: string; failure: WindowFailure }
	| { type: 'retry'; window: string }
	| { type: 'close'; window: string; left: boolean }
	| { type: 'focus'; window: string }
	| { type: 'media'; value: MediaServer };

const WINDOW_NAME = 'rocketchat-conference';

const LOG_LENGTH = 8;

type Target = { callId: string; callName: string } | { startIn: string; callName: string };

/** One name per conference; a call about to be started is named after its room. */
const windowNameFor = (target: Target): string =>
	'callId' in target ? `${WINDOW_NAME}-${target.callId}` : `${WINDOW_NAME}-new-${target.startIn}`;

const say = (state: FlowState, ...lines: string[]): FlowState => ({ ...state, log: [...state.log, ...lines].slice(-LOG_LENGTH) });

const withWindow = (state: FlowState, name: string, change: (window: FlowWindow) => FlowWindow): FlowState => ({
	...state,
	windows: state.windows.map((window) => (window.name === name ? change(window) : window)),
});

const withoutWindow = (state: FlowState, name: string): FlowState => ({
	...state,
	windows: state.windows.filter((window) => window.name !== name),
	focused: state.focused === name ? undefined : state.focused,
});

/** The application being asked for a call's window, by a click anywhere in the workspace. */
const ask = (state: FlowState, target: Target): FlowState => {
	const name = windowNameFor(target);

	if (state.windows.some((window) => window.name === name)) {
		return say({ ...state, focused: name }, 'That call already has a window: focused, not reloaded.');
	}

	return say(
		{ ...state, windows: [...state.windows, { name, ...target, phase: 'preflight' }], focused: name },
		`Opened the window "${name}".`,
	);
};

const fail = (state: FlowState, name: string, failure: WindowFailure): FlowState => {
	const failed = state.windows.find((window) => window.name === name);
	const movedAway = failure === WindowFailure.JoinedElsewhere;
	const calls =
		failure === WindowFailure.CallEnded
			? state.calls.filter(({ id }) => id !== failed?.callId)
			: state.calls.map((call) => (movedAway && call.id === failed?.callId ? { ...call, elsewhere: true } : call));

	return say(
		{ ...withWindow(state, name, (window) => ({ ...window, phase: 'failed', failure })), calls },
		movedAway
			? 'The call moved to another device: the window stays and says so, and reports no leave, since they are still in the call.'
			: 'The call stopped on its own: the window stays and says why.',
	);
};

const confirm = (state: FlowState, name: string): FlowState => {
	const window = state.windows.find((candidate) => candidate.name === name);
	if (!window) {
		return state;
	}

	if (window.callId) {
		return say(
			withWindow(state, name, (current) => ({ ...current, phase: 'connecting' })),
			'Joined on the server. Connecting to the media server…',
		);
	}

	const callsStarted = state.callsStarted + 1;
	const call: FlowCall = { id: `${window.startIn}-${callsStarted}`, name: window.callName };
	const renamed = `${WINDOW_NAME}-${call.id}`;

	return say(
		{
			...withWindow(state, name, () => ({ name: renamed, callId: call.id, callName: call.name, phase: 'connecting' })),
			calls: [...state.calls, call],
			focused: renamed,
			callsStarted,
		},
		`Call created and joined. The window names itself "${renamed}", so asking for this call again finds it.`,
	);
};

const settle = (state: FlowState, name: string): FlowState => {
	const window = state.windows.find((candidate) => candidate.name === name);
	if (window?.phase !== 'connecting') {
		return state;
	}

	if (state.mediaServer === 'unreachable') {
		return fail(state, name, WindowFailure.MediaUnreachable);
	}

	if (state.mediaServer === 'not-configured') {
		return fail(state, name, WindowFailure.CallsUnavailable);
	}

	const call = state.calls.find(({ id }) => id === window.callId);
	const connected = withWindow(state, name, (current) => ({ ...current, phase: 'in-call', failure: undefined }));

	if (!call?.elsewhere) {
		return say(connected, 'Connected.');
	}

	return say(
		{ ...connected, calls: state.calls.map((other) => (other.id === call.id ? { ...other, elsewhere: false } : other)) },
		'Connected. The other device is disconnected and says the call was joined somewhere else.',
	);
};

export const initialFlowState = (mediaServer: MediaServer = 'reachable'): FlowState => ({
	mediaServer,
	calls: [
		{ id: 'weekly-sync', name: 'Weekly sync' },
		{ id: 'ada', name: 'Ada Lovelace' },
		{ id: 'design-review', name: 'Design review', elsewhere: true },
	],
	windows: [],
	log: [],
	callsStarted: 0,
});

export const flowReducer = (state: FlowState, action: FlowAction): FlowState => {
	switch (action.type) {
		case 'open': {
			const call = state.calls.find(({ id }) => id === action.callId);

			return call ? ask(state, { callId: call.id, callName: call.name }) : state;
		}
		case 'start':
			return ask(state, { startIn: action.room, callName: `Meeting in #${action.room}` });
		case 'confirm':
			return confirm(state, action.window);
		case 'settle':
			return settle(state, action.window);
		case 'fail':
			return fail(state, action.window, action.failure);
		case 'retry':
			return say(
				withWindow(state, action.window, (window) => ({ ...window, phase: 'connecting', failure: undefined })),
				'Joining again from the same window…',
			);
		case 'close':
			return say(
				withoutWindow(state, action.window),
				action.left ? 'Left the call: the leave is reported and the window closes, because the user asked.' : 'Window closed by the user.',
			);
		case 'focus':
			return state.windows.some(({ name }) => name === action.window) ? { ...state, focused: action.window } : state;
		case 'media':
			return { ...state, mediaServer: action.value };
	}
};
