/* One simulator; its parts are a few lines each and only make sense together. */
/* oxlint-disable react/no-multi-comp */
import { Box, Button, IconButton, Select, Tag, Throbber } from '@rocket.chat/fuselage';
import type { Dispatch } from 'react';
import { useEffect, useId, useMemo, useReducer } from 'react';

import type { FlowAction, FlowCall, FlowWindow, MediaServer } from './windowFlowsModel.js';
import { flowReducer, initialFlowState } from './windowFlowsModel.js';
import { ConferenceContext } from '../../context/ConferenceContext.js';
import { CallContexts, remoteParticipants } from '../../fixtures/callFixtures.js';
import { buildConferenceContext, embeddedCapabilities, JOHN_DOE_ID } from '../../fixtures/storyFixtures.js';
import { buildConferenceMember } from '../../fixtures/testFixtures.js';
import { WindowFailure } from '../../lib/windowFailures.js';
import ConferenceWindow from '../ConferenceWindow.js';

/** Long enough to see the window connecting, short enough not to be waited on. */
const CONNECT_MS = 400;

const ROOM = 'general';

const mediaServerOptions: [MediaServer, string][] = [
	['reachable', 'Reachable'],
	['unreachable', 'Unreachable'],
	['not-configured', 'Not set up or not licensed'],
];

/** What can happen to a call from outside the window, which a story has to be able to cause. */
const disruptions: { failure: WindowFailure; label: string }[] = [
	{ failure: WindowFailure.ConnectionLost, label: 'Drop connection' },
	{ failure: WindowFailure.JoinedElsewhere, label: 'Join on another device' },
	{ failure: WindowFailure.Removed, label: 'Remove me' },
	{ failure: WindowFailure.CallEnded, label: 'End call' },
];

const others = [
	buildConferenceMember({ _id: 'ada', username: 'ada', name: 'Ada Lovelace' }),
	buildConferenceMember({ _id: 'grace', username: 'grace', name: 'Grace Hopper' }),
];

const self = buildConferenceMember({ _id: JOHN_DOE_ID, username: 'john.doe', name: 'John Doe' });

type CallWindowProps = {
	window: FlowWindow;
	call?: FlowCall;
	dispatch: Dispatch<FlowAction>;
};

/**
 * The conference window itself, told about its call by the simulator instead of by a server: the preflight, the
 * call and every page it shows in between are the ones the application renders.
 */
const CallWindow = ({ window, call, dispatch }: CallWindowProps) => {
	const { name, phase, failure, callId, callName } = window;
	const heldElsewhere = phase === 'preflight' && !!call?.elsewhere;

	// The media server answering, or not: which of the two is the story's to say.
	useEffect(() => {
		if (phase !== 'connecting') {
			return;
		}

		const timeout = setTimeout(() => dispatch({ type: 'settle', window: name }), CONNECT_MS);

		return () => clearTimeout(timeout);
	}, [phase, name, dispatch]);

	const conference = useMemo(
		() =>
			buildConferenceContext({
				callId: callId ?? 'new',
				call: {
					name: callName,
					members: phase === 'in-call' ? [...others, self] : others,
					capabilities: embeddedCapabilities,
				},
				room: { rid: 'room-id', name: ROOM, type: 'c' },
				session: {
					joined: phase === 'in-call',
					embedded: true,
					loading: phase === 'connecting',
					heldElsewhere,
					dropped: phase === 'failed' ? failure : undefined,
					rejoin: () => dispatch({ type: 'retry', window: name }),
				},
				actions: {
					join: () => dispatch({ type: 'confirm', window: name }),
					leave: () => dispatch({ type: 'close', window: name, left: false }),
				},
				slots: { loading: <Throbber aria-label='Connecting' /> },
			}),
		[callId, callName, phase, failure, heldElsewhere, name, dispatch],
	);

	const callActions = useMemo(() => ({ leave: () => dispatch({ type: 'close', window: name, left: true }) }), [dispatch, name]);

	return (
		<CallContexts state={{ remoteParticipants: remoteParticipants.slice(0, 2) }} actions={callActions}>
			<ConferenceContext.Provider value={conference}>
				<ConferenceWindow />
			</ConferenceContext.Provider>
		</CallContexts>
	);
};

type WindowFrameProps = CallWindowProps & {
	focused: boolean;
};

const WindowFrame = ({ window, call, focused, dispatch }: WindowFrameProps) => (
	<Box display='flex' flexDirection='column' width={800} maxWidth='100%'>
		<Box
			is='section'
			aria-label={`Window ${window.name}`}
			aria-current={focused ? 'true' : undefined}
			display='flex'
			flexDirection='column'
			height={560}
			overflow='hidden'
			borderRadius='medium'
			backgroundColor='surface-light'
			style={{ outline: focused ? '2px solid #1d74f5' : '1px solid #6c727a' }}
			onClick={() => dispatch({ type: 'focus', window: window.name })}
		>
			<Box
				display='flex'
				alignItems='center'
				justifyContent='space-between'
				paddingInlineStart={12}
				paddingInlineEnd={4}
				paddingBlock={4}
				backgroundColor='surface-hover'
			>
				<Box is='span' fontScale='c1' fontFamily='mono' color='default' withTruncatedText>
					{window.name}
				</Box>
				<IconButton
					size='mini'
					variant='secondary'
					icon='cross'
					title='Close window'
					aria-label='Close window'
					onClick={() => dispatch({ type: 'close', window: window.name, left: window.phase === 'in-call' })}
				/>
			</Box>
			<Box display='flex' flexDirection='column' flexGrow={1} minHeight={0} alignItems='stretch' justifyContent='center'>
				<CallWindow window={window} call={call} dispatch={dispatch} />
			</Box>
		</Box>

		{window.phase === 'in-call' && (
			<Box display='flex' flexWrap='wrap' alignItems='center' marginBlockStart={8} style={{ gap: 4 }}>
				<Box fontScale='c1' color='hint' marginInlineEnd={4}>
					Make it fail:
				</Box>
				{disruptions.map(({ failure, label }) => (
					<Button key={failure} size='mini' variant='secondary' onClick={() => dispatch({ type: 'fail', window: window.name, failure })}>
						{label}
					</Button>
				))}
			</Box>
		)}
	</Box>
);

export type WindowFlowsSimulatorProps = {
	/** How the media server answers when the story opens. The select in the workspace changes it from there. */
	mediaServer?: MediaServer;
};

/**
 * A workspace and the call windows it opens. The workspace and the window management are simulated; what each
 * window shows is the real conference window.
 *
 * On the left, what the user clicks in the main application to reach a call. On the right, the windows that
 * produces, each under the name the browser knows it by. Below each window that is in a call, the things that
 * can go wrong with one.
 */
const WindowFlowsSimulator = ({ mediaServer = 'reachable' }: WindowFlowsSimulatorProps) => {
	const [state, dispatch] = useReducer(flowReducer, mediaServer, initialFlowState);
	const mediaServerId = useId();

	const windowShowing = (callId: string) => state.windows.find((window) => window.callId === callId);

	return (
		<Box display='flex' flexGrow={1} minHeight={0} backgroundColor='surface-tint'>
			<Box
				is='aside'
				aria-label='Workspace'
				display='flex'
				flexDirection='column'
				flexShrink={0}
				width={320}
				padding={16}
				backgroundColor='surface-light'
				overflow='auto'
				style={{ gap: 16 }}
			>
				<Box>
					<Box fontScale='h4' color='default'>
						Workspace
					</Box>
					<Box fontScale='c1' color='hint'>
						One window per conference.
					</Box>
				</Box>

				<Box is='ul' aria-label='Calls running now' display='flex' flexDirection='column' style={{ gap: 8 }}>
					{state.calls.map((call) => {
						const open = windowShowing(call.id);

						return (
							<Box is='li' key={call.id} display='flex' alignItems='center' justifyContent='space-between' style={{ gap: 8 }}>
								<Box display='flex' flexDirection='column' minWidth={0}>
									<Box fontScale='p2m' color='default' withTruncatedText>
										{call.name}
									</Box>
									{call.elsewhere && <Tag>In it on another device</Tag>}
								</Box>
								<Button
									size='small'
									variant={open ? 'secondary' : 'primary'}
									aria-label={`${open ? 'Open' : 'Join'} ${call.name}`}
									onClick={() => dispatch({ type: 'open', callId: call.id })}
								>
									{open ? 'Open' : 'Join'}
								</Button>
							</Box>
						);
					})}
				</Box>

				<Button variant='secondary' icon='video' onClick={() => dispatch({ type: 'start', room: ROOM })}>
					Start a call in #{ROOM}
				</Button>

				<Box display='flex' flexDirection='column' style={{ gap: 4 }}>
					<Box is='label' htmlFor={mediaServerId} fontScale='c1' color='hint'>
						Media server
					</Box>
					<Select
						id={mediaServerId}
						value={state.mediaServer}
						options={mediaServerOptions}
						onChange={(value) => dispatch({ type: 'media', value })}
					/>
				</Box>

				<Box display='flex' flexDirection='column' flexGrow={1} minHeight={0}>
					<Box fontScale='c1' color='hint' marginBlockEnd={4}>
						What happened
					</Box>
					<Box role='log' aria-label='What happened'>
						<Box is='ol' display='flex' flexDirection='column' style={{ gap: 6 }}>
							{state.log.map((line, index) => (
								// Lines can repeat and carry no id of their own, so a line's place among those kept is part of its key.
								<Box is='li' key={`${index}-${line}`} fontScale='c1' color='default'>
									{line}
								</Box>
							))}
						</Box>
					</Box>
				</Box>
			</Box>

			<Box
				aria-label='Call windows'
				role='group'
				display='flex'
				flexWrap='wrap'
				flexGrow={1}
				minWidth={0}
				alignContent='flex-start'
				padding={16}
				overflow='auto'
				style={{ gap: 16 }}
			>
				{state.windows.length === 0 && (
					<Box fontScale='p2' color='hint'>
						No call window is open.
					</Box>
				)}
				{state.windows.map((window) => (
					<WindowFrame
						key={window.name}
						window={window}
						call={state.calls.find(({ id }) => id === window.callId)}
						focused={state.focused === window.name}
						dispatch={dispatch}
					/>
				))}
			</Box>
		</Box>
	);
};

export default WindowFlowsSimulator;
