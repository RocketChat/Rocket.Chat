import type {
	PluginFeature,
	PluginParticipant,
	PluginParticipantPermissions,
	PluginSelf,
	ProviderPluginActions,
	ProviderPluginControls,
} from '@rocket.chat/ui-conference';
import { PLUGIN_FEATURES } from '@rocket.chat/ui-conference';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The namespace every message of this protocol carries, in both directions.
 *
 * The contract itself — who sends what, and what each message means — is in
 * [the feature doc](../../../../../../docs/features/video-conference-persistent-chat/README.md).
 */
const PLUGIN_NS = 'rocketchat:videoconf';

/** The bare action under the namespace, or undefined for a message that is not this protocol's. */
const readAction = (action: string): string | undefined =>
	action.startsWith(`${PLUGIN_NS}/`) ? action.slice(PLUGIN_NS.length + 1) : undefined;

/**
 * What a dial-out asks of the provider beyond the destination.
 *
 * The plugin forwards these as given to the conference's `dial` request, which requires all three, so a call
 * placed from here is an audio-only guest and never anything with more standing.
 */
const DIAL_OUT_DEFAULTS = { role: 'GUEST', protocol: 'auto', call_type: 'audio' } as const;

type UseProviderPluginOptions = {
	/**
	 * The provider page in the iframe, and the origin its messages have to come from. Undefined for a provider
	 * that has no page of its own — nothing to talk to, and no origin to check a message against.
	 */
	conferenceUrl: string | undefined;
	/** Whether the chat panel is open, which is what the plugin's own control reflects. */
	chatVisible: boolean;
	/** The same for the people panel, which the provider's own list is hidden in favour of. */
	participantsVisible: boolean;
	/** Whether the chat has anything unread, which is what that control's badge reflects. */
	hasUnread: boolean;
	/**
	 * Whether the viewer may start sharing their screen. The provider's page owns that button, so this is only
	 * honoured by a plugin that can hold it back, and nothing stops a presentation already running.
	 */
	screenShareAllowed: boolean;
	/** The plugin's chat control was used: open or close the chat panel. */
	onToggleChat: (active: boolean) => void;
	/** The plugin's people control was used: open or close the members panel. */
	onToggleParticipants: (active: boolean) => void;
	/**
	 * The user left the call from inside the provider's page. A provider with a page of its own keeps its own
	 * hang-up button, so this is the only way this window hears about it — see the `disconnected` case below
	 * for why only a deliberate leave gets here.
	 */
	onLeave: () => void;
	/**
	 * The call ended without the user having chosen to leave it.
	 *
	 * A drop and a deliberate leave look alike from here until the user says which they meant, so neither is
	 * safe to act on alone — see the `disconnected` case below. A deliberate leave reaches `onLeave` instead.
	 */
	onDropped?: () => void;
	/**
	 * The only host pressed the provider's Leave button while others are still in the call, and the plugin held
	 * the leave back so somebody can be handed the call first. The call goes on until `leave` is sent.
	 */
	onSelectNewHost?: () => void;
};

const isPluginFeature = (value: unknown): value is PluginFeature => PLUGIN_FEATURES.includes(value as PluginFeature);

const toFeatures = (value: unknown): ReadonlySet<PluginFeature> => new Set(Array.isArray(value) ? value.filter(isPluginFeature) : []);

const toPermissions = (value: unknown): PluginParticipantPermissions => {
	const can = (value ?? {}) as Record<string, unknown>;

	return {
		control: can.control === true,
		mute: can.mute === true,
		disconnect: can.disconnect === true,
		transfer: can.transfer === true,
		spotlight: can.spotlight === true,
		fecc: can.fecc === true,
		raiseHand: can.raiseHand === true,
		changeLayout: can.changeLayout === true,
	};
};

// Every field is read from a frame this page cannot see into, so nothing is taken on trust: a missing `can`
// would otherwise be a control asking a flag of `undefined` as the panel renders.
const toParticipant = (value: unknown): PluginParticipant | undefined => {
	if (!value || typeof value !== 'object') {
		return undefined;
	}

	const { uuid, displayName, can, ...flags } = value as Record<string, unknown>;

	if (typeof uuid !== 'string' || !uuid) {
		return undefined;
	}

	return {
		uuid,
		displayName: typeof displayName === 'string' ? displayName : '',
		isWaiting: flags.isWaiting === true,
		isHost: flags.isHost === true,
		isMuted: flags.isMuted === true,
		isClientMuted: flags.isClientMuted === true,
		isCameraMuted: flags.isCameraMuted === true,
		isPresenting: flags.isPresenting === true,
		isSpotlight: flags.isSpotlight === true,
		raisedHand: flags.raisedHand === true,
		can: toPermissions(can),
	};
};

const toSelf = (value: Record<string, unknown>): PluginSelf | undefined => {
	if (typeof value.participantUuid !== 'string' || !value.participantUuid) {
		return undefined;
	}

	return {
		participantUuid: value.participantUuid,
		micMuted: value.micMuted === true,
		camMuted: value.camMuted === true,
		clientMuted: value.clientMuted === true,
		isHost: value.isHost === true,
		canControl: value.canControl === true,
	};
};

/**
 * Dial-out is offered whether or not the plugin announces it: Pexip's plugin handles it but leaves it off its
 * list. Drop this once that plugin names it.
 */
const withDialOut = (features: ReadonlySet<PluginFeature>): ReadonlySet<PluginFeature> => new Set<PluginFeature>([...features, 'dial-out']);

const NO_FEATURES: ReadonlySet<PluginFeature> = new Set();
const NO_PARTICIPANTS: PluginParticipant[] = [];

/**
 * Keeps a provider plugin's chat control and this page's chat panel saying the same thing, and hands back what
 * the plugin says about the call so the panels beside the frame can show it.
 *
 * Inert for a provider that posts none of these messages: a call that runs inside this page has no iframe at
 * all, and a provider page without a plugin never says `ready` — which leaves no features, nobody in the call,
 * and every action a no-op.
 */
export const useProviderPlugin = ({
	conferenceUrl,
	chatVisible,
	participantsVisible,
	hasUnread,
	screenShareAllowed,
	onToggleChat,
	onToggleParticipants,
	onLeave,
	onDropped,
	onSelectNewHost,
}: UseProviderPluginOptions): ProviderPluginControls => {
	// Learned from the messages it sends, not from the iframe this page renders: a plugin may run in a frame
	// *inside* the provider's page, where a message posted to the provider's own window would never reach it.
	const pluginWindowRef = useRef<Window | null>(null);
	// Answered to the origin it spoke from, since `transfer` carries a conference PIN. A sandboxed frame reports
	// the opaque `null`, which no concrete target origin can name, and only there is the wildcard the only way.
	const targetOriginRef = useRef('*');

	// Read inside the listener, which is bound once per call rather than on every panel toggle.
	const chatVisibleRef = useRef(chatVisible);
	chatVisibleRef.current = chatVisible;
	const participantsVisibleRef = useRef(participantsVisible);
	participantsVisibleRef.current = participantsVisible;
	const hasUnreadRef = useRef(hasUnread);
	hasUnreadRef.current = hasUnread;
	const screenShareAllowedRef = useRef(screenShareAllowed);
	screenShareAllowedRef.current = screenShareAllowed;
	const onToggleChatRef = useRef(onToggleChat);
	onToggleChatRef.current = onToggleChat;
	const onToggleParticipantsRef = useRef(onToggleParticipants);
	onToggleParticipantsRef.current = onToggleParticipants;
	const onLeaveRef = useRef(onLeave);
	onLeaveRef.current = onLeave;
	const onDroppedRef = useRef(onDropped);
	onDroppedRef.current = onDropped;
	const onSelectNewHostRef = useRef(onSelectNewHost);
	onSelectNewHostRef.current = onSelectNewHost;

	// `disconnected` also arrives from a prejoin screen, where nobody has joined: reporting a leave from there
	// would end the call for everyone still on their way into it.
	const wasConnectedRef = useRef(false);

	// Held in a ref like everything else the listener reads, so a language change does not rebind it.
	const dispatchToastMessage = useToastMessageDispatch();
	const { t } = useTranslation();
	const reportDialOutRef = useRef<(dialled: boolean, detail: string) => void>(() => undefined);
	reportDialOutRef.current = (dialled, detail) => {
		if (dialled) {
			dispatchToastMessage({ type: 'success', message: t('Calling__roomName__', { roomName: detail }) });
			return;
		}

		dispatchToastMessage({ type: 'error', message: detail || t('Error') });
	};

	const [features, setFeatures] = useState<ReadonlySet<PluginFeature>>(NO_FEATURES);
	const [self, setSelf] = useState<PluginSelf>();
	const [participants, setParticipants] = useState<PluginParticipant[]>(NO_PARTICIPANTS);

	const postToPlugin = useCallback((action: string, data: Record<string, unknown> = {}) => {
		pluginWindowRef.current?.postMessage({ action: `${PLUGIN_NS}/${action}`, ...data }, targetOriginRef.current);
	}, []);

	useEffect(() => {
		let expectedOrigin: string;
		try {
			expectedOrigin = conferenceUrl ? new URL(conferenceUrl).origin : '';
		} catch {
			expectedOrigin = '';
		}

		// Without a page to attribute messages to, listening means acting on whatever else can reach this window.
		if (!expectedOrigin) {
			return;
		}

		const handleMessage = (event: MessageEvent) => {
			const data = event.data as Record<string, unknown> | null;
			if (!data || typeof data !== 'object') {
				return;
			}

			const { action } = data;
			if (typeof action !== 'string') {
				return;
			}

			const name = readAction(action);
			if (!name) {
				return;
			}

			// A sandbox without `allow-same-origin` reports the opaque `null` rather than its document's origin.
			if (event.origin !== expectedOrigin && event.origin !== 'null') {
				return;
			}

			// Re-read every message, so a reloaded page is answered in its new frame rather than the one that went.
			if (event.source) {
				pluginWindowRef.current = event.source as Window;
				targetOriginRef.current = event.origin === 'null' ? '*' : event.origin;
			}

			switch (name) {
				case 'ready':
					// Said once per page, so a reload is a new session whose old roster describes nobody.
					setFeatures(withDialOut(toFeatures(data.features)));
					setSelf(undefined);
					setParticipants(NO_PARTICIPANTS);

					// The plugin's control renders before it hears anything, so this is the one message that must
					// be answered.
					postToPlugin('chat-state', { active: chatVisibleRef.current });
					postToPlugin('participants-state', { active: participantsVisibleRef.current });
					postToPlugin('chat-unread', { unread: hasUnreadRef.current });
					// The plugin lets everyone share until told otherwise, so a viewer who may not is told before
					// they are past the prejoin screen and can reach the button.
					postToPlugin('screen-share', { allowed: screenShareAllowedRef.current });
					// The plugin holds the last host's Leave back only for a window that says it can ask them who takes
					// over. One that never answers `select-new-host` would leave them with no way out of the call.
					postToPlugin('host-handover', { supported: onSelectNewHostRef.current !== undefined });
					break;

				case 'connected':
					// Past the prejoin screen and into the call, which is when the controls appear.
					wasConnectedRef.current = true;
					break;

				case 'disconnected':
					// The plugin forgets the roster on a disconnect without publishing the empty one, so whoever was
					// in the call is not left on show for a connection that is gone.
					setSelf(undefined);
					setParticipants(NO_PARTICIPANTS);

					// Nothing from a prejoin screen, where nobody has joined: reporting a leave from there would
					// end the call for everyone still on their way into it.
					if (!wasConnectedRef.current) {
						break;
					}

					wasConnectedRef.current = false;

					// A deliberate leave is acted on. A drop is the provider's to recover, and closing the window
					// under it turns a blip into a departure, so that goes to whoever can ask the user which it was.
					if (data.userInitiated === true) {
						onLeaveRef.current();
						break;
					}

					onDroppedRef.current?.();
					break;

				case 'select-new-host':
					onSelectNewHostRef.current?.();
					break;

				case 'toggle-participants':
					onToggleParticipantsRef.current(data.active === true);
					break;

				case 'toggle-chat':
					// Nothing is answered here: the panel moves, and the effect below reports where it ended up.
					onToggleChatRef.current(data.active === true);
					break;

				case 'self':
					setSelf(toSelf(data));
					break;

				// A number is dialled into the call rather than invited to it, so nothing appears anywhere to say
				// it worked — the provider's answer is the only account of it there is.
				case 'dial-out-success':
					reportDialOutRef.current(true, typeof data.displayName === 'string' ? data.displayName : '');
					break;

				case 'dial-out-error':
					reportDialOutRef.current(false, typeof data.message === 'string' ? data.message : '');
					break;

				case 'roster':
					// The whole list every time: whoever is not in it left.
					setParticipants(Array.isArray(data.participants) ? data.participants.flatMap((entry) => toParticipant(entry) ?? []) : []);
					break;
			}
		};

		window.addEventListener('message', handleMessage);
		return () => window.removeEventListener('message', handleMessage);
	}, [conferenceUrl, postToPlugin]);

	// Pushed rather than answered, so every way of moving the panel keeps the provider's control honest.
	useEffect(() => {
		postToPlugin('chat-state', { active: chatVisible });
	}, [chatVisible, postToPlugin]);

	useEffect(() => {
		postToPlugin('participants-state', { active: participantsVisible });
	}, [participantsVisible, postToPlugin]);

	useEffect(() => {
		postToPlugin('chat-unread', { unread: hasUnread });
	}, [hasUnread, postToPlugin]);

	useEffect(() => {
		postToPlugin('screen-share', { allowed: screenShareAllowed });
	}, [screenShareAllowed, postToPlugin]);

	const actions = useMemo(
		(): ProviderPluginActions => ({
			mute: (participantUuid, muted) => postToPlugin('mute', { participantUuid, muted }),
			muteVideo: (participantUuid, muted) => postToPlugin('mute-video', { participantUuid, muted }),
			admit: (participantUuid) => postToPlugin('admit', { participantUuid }),
			disconnect: (participantUuid) => postToPlugin('disconnect', { participantUuid }),
			spotlight: (participantUuid, active) => postToPlugin('spotlight', { participantUuid, active }),
			raiseHand: (participantUuid, raised) => postToPlugin('raise-hand', { participantUuid, raised }),
			setRole: (participantUuid, role) => postToPlugin('set-role', { participantUuid, role }),
			dialOut: (destination) => postToPlugin('dial-out', { ...DIAL_OUT_DEFAULTS, destination }),
			leave: () => postToPlugin('leave'),
			refreshRoster: () => postToPlugin('refresh-roster'),
		}),
		[postToPlugin],
	);

	return { features, self, participants, actions };
};
