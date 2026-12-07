import type { ConferenceContextValue, ConferenceFailure, ConferencePanel } from '@rocket.chat/ui-conference';
import { ConferenceContext, useCallDevicesInitialState } from '@rocket.chat/ui-conference';
import {
	useEndpoint,
	usePermission,
	useSetting,
	useUserId,
	useUserPreference,
	useUserSubscription,
	useSetModal,
} from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Suspense, useCallback, useMemo, useRef, useState } from 'react';

import { ReactiveUserStatus } from '../../../components/UserStatus';
import { videoConferenceQueryKeys } from '../../../lib/queryKeys';
import { isRefusal } from '../../../lib/utils/isRefusal';
import { embeddedCallProviders } from '../../../lib/videoConference/embeddedCallProviders';
import { useUnreadDisplay } from '../../../sidebar/hooks/useUnreadDisplay';
import PageLoading from '../../root/PageLoading';
import ConferenceChat from '../ConferenceChat';
import ConferenceDisconnectedModal from '../ConferenceDisconnectedModal';
import ConferencePageError from '../ConferencePageError';
import ConferenceUnauthorizedPage from '../ConferenceUnauthorizedPage';
import ConferenceUserPicker from '../components/ConferenceUserPicker';
import { useConferenceEmbedded } from '../hooks/useConferenceEmbedded';
import { useConferencePresenceLease } from '../hooks/useConferencePresenceLease';
import { useConferenceSubscription } from '../hooks/useConferenceSubscription';
import { useConfinedNavigation } from '../hooks/useConfinedNavigation';
import { useLastHostHandover } from '../hooks/useLastHostHandover';
import { useLeaveConferenceOnClose } from '../hooks/useLeaveConferenceOnClose';
import { useLobbyRefresh } from '../hooks/useLobbyRefresh';
import { useProviderPlugin } from '../hooks/useProviderPlugin';
import { PEXIP_PROVIDER_NAME } from '../lib/callWindow';
import { conferencePreflightMedia } from '../lib/conferencePreflightMedia';

const emptyUnreadData = { alert: false, userMentions: 0, unread: 0, groupMentions: 0 } as const;

/**
 * Why a read failed, reduced to the one distinction the window acts on.
 *
 * A refusal is an answer about the call — it is gone, or was never this reader's. Anything else is the server
 * not having been reached, which says nothing about the call at all.
 */
const failureFor = (error: unknown): ConferenceFailure | undefined =>
	error ? { kind: isRefusal(error) ? 'refused' : 'unreachable' } : undefined;

/**
 * Everything the conference window is told, answered from where the truth actually lives.
 *
 * The window itself reaches no server and knows no route: this is the whole of the wiring between it and the
 * workspace — the reads, the five things that can be done to a call, the effects that keep a participant
 * counted as present, the parts of the window only the product can build, and the provider of a call that runs in here.
 */
const ConferenceProvider = ({ callId, children }: { callId: string; children: ReactNode }) => {
	const { call, room, conference } = useConferenceEmbedded(callId);

	const isPexip = conference.providerName === PEXIP_PROVIDER_NAME;
	const queryClient = useQueryClient();
	const setModal = useSetModal();

	const ring = useEndpoint('POST', '/v1/video-conference.ring');
	const shareChatEndpoint = useEndpoint('POST', '/v1/video-conference.share-chat');
	const addParticipantsEndpoint = useEndpoint('POST', '/v1/video-conference.add-participants');

	// Which thread is open over the chat, rather than the thread itself. It lives here because navigation can
	// open one too — a message link followed inside the call window is confined to it, and landing on a thread is
	// how that arrives.
	const [openThread, setOpenThread] = useState<string>();
	useConfinedNavigation({ onOpenThread: room.tmid ? undefined : setOpenThread });

	const { leaveNow } = useLeaveConferenceOnClose(callId, conference.departure);

	// The call is treated as over, and the reader is given a few seconds to say it was the network rather than
	// them. Leaving is what the countdown arrives at on its own, so nothing is lost by saying nothing.
	const handleDropped = useCallback(() => {
		setModal(
			<ConferenceDisconnectedModal
				onCancel={() => setModal(null)}
				onClose={() => {
					setModal(null);
					leaveNow();
				}}
			/>,
		);
	}, [setModal, leaveNow]);

	// A provider that reports who is connected decides presence alone, so there is no lease for this window to renew.
	useConferencePresenceLease(callId, conference.joined && !call.capabilities.providerPresence);
	useConferenceSubscription(room.rid);

	// Who is reading, and what the workspace and their preferences have already settled. Read once here rather
	// than by each row that needs one: the logged-in user, a setting, a preference and a permission are all the
	// application's to answer, and the window is meant to render without one.
	// `null` rather than `undefined` where nobody is logged in: the window has one way of saying that.
	const uid = useUserId() ?? null;
	const useRealName = useSetting('UI_Use_Real_Name', false);
	const displayAvatars = useUserPreference<boolean>('displayAvatars', true) ?? true;
	// `video-conference.ring` refuses without it, so a caller who lacks it is offered nothing to press rather
	// than a button that can only fail.
	const canRingUsers = usePermission('videoconf-ring-users');
	// Scoped to the room, so its owners and moderators are granted it there whatever their global roles.
	const canShareScreen = usePermission('videoconf-share-screen', room.rid);

	// What the chat button's mark says, worked out here because which unread rules a room honours — and whether
	// its reader asked not to be told about it at all — is the product's business rather than the window's.
	const subscription = useUserSubscription(room.rid ?? '');
	const { showUnread, unreadCount, unreadVariant, unreadTitle } = useUnreadDisplay(subscription ?? emptyUnreadData);

	/**
	 * Which panel the window is showing, held here rather than in the window because a provider's page can carry
	 * its own chat and participants buttons — those are outside the window, and the plugin below is what hears
	 * them. See `panel` on the conference context.
	 */
	const [activePanel, setActivePanel] = useState<ConferencePanel | undefined>();
	const panel = useMemo(() => ({ active: activePanel, set: setActivePanel }), [activePanel]);

	const chatVisible = activePanel === 'chat';
	// Nothing is unread about a chat the reader is looking at.
	const hasUnread =
		!chatVisible && ((showUnread && unreadCount.total > 0) || (Boolean(subscription?.alert) && !subscription?.hideUnreadStatus));

	// The handover reads the plugin's roster and the plugin asks for the handover, so one of the two is wired late.
	const selectNewHostRef = useRef<() => void>(undefined);

	// Keeps the provider's own controls and this window's panels saying the same thing, and hands back who the
	// provider has in the call and what may be asked of them — which is what the people panel renders from.
	// Inert for a provider that speaks none of it.
	const provider = useProviderPlugin({
		conferenceUrl: conference.url,
		chatVisible,
		participantsVisible: activePanel === 'members',
		hasUnread,
		screenShareAllowed: canShareScreen,
		onToggleChat: (active) => setActivePanel(active ? 'chat' : undefined),
		onToggleParticipants: (active) => setActivePanel(active ? 'members' : undefined),
		// The same thing hanging up does for a provider that runs the call in here: report the departure and
		// close the window, rather than leave a dead frame open and the roster claiming they are still in it.
		onLeave: leaveNow,
		onDropped: handleDropped,
		onSelectNewHost: () => selectNewHostRef.current?.(),
	});
	selectNewHostRef.current = useLastHostHandover(provider);
	useLobbyRefresh(call.members, conference.externalParticipants, provider);

	// A provider that runs the call in here wraps the window from before the join, so joining connects it rather than
	// mounting anything. Without one registered, a join with no URL has nothing to show.
	const EmbeddedCallProvider = conference.providerName ? embeddedCallProviders.get(conference.providerName) : undefined;
	const embedded = conference.embedded && Boolean(EmbeddedCallProvider);

	// Read from where the preflight put it rather than from this window's own join: starting a call joins on the
	// *start* screen, and this window then finds the result in the cache having never asked.
	const { preferences, devices } = useCallDevicesInitialState(call.capabilities);
	const callPreferences = useMemo(() => ({ ...preferences, ...devices }), [preferences, devices]);

	const thread = useMemo(
		() => ({
			tmid: openThread,
			open: (tmid: string) => setOpenThread(tmid),
			close: () => setOpenThread(undefined),
		}),
		[openThread],
	);

	const actions = useMemo(
		(): ConferenceContextValue['actions'] => ({
			join: (preferences, name) => conference.join({ state: preferences, name }),
			leave: leaveNow,
			ringMember: async (memberId) => {
				await ring({ callId, userId: memberId });
			},
			shareChat: async (mode, users) => {
				// Named nobody, the server works out which members cannot read the chat. Named people, it brings
				// those people into the conversation whether or not anyone was locked out.
				await shareChatEndpoint({ callId, mode, ...(users?.length ? { users } : {}) });
				// The server broadcasts the change to every participant, but the one who asked for it should not
				// wait for the round trip to see their own notice go away.
				void queryClient.invalidateQueries({ queryKey: videoConferenceQueryKeys.conference(callId) });
			},
			addParticipants: async (users, ringThem, dialOut) => {
				const { added, dial } = await addParticipantsEndpoint({ callId, users, ring: ringThem, dialOut });

				// Read the call again rather than waiting to be told about our own doing: the window is watching the
				// conference for changes other people make, and leaning on that for a change made *here* left the
				// members panel — the very panel this was opened from — still listing who was in the call before.
				if (added.length) {
					void queryClient.invalidateQueries({ queryKey: videoConferenceQueryKeys.conference(callId) });
				}

				return { added: added.length, dial };
			},
		}),
		[addParticipantsEndpoint, callId, conference, leaveNow, queryClient, ring, shareChatEndpoint],
	);

	const renderMemberStatus = useCallback((uid: string) => <ReactiveUserStatus uid={uid} />, []);

	const renderUserPicker = useCallback(
		(props: Parameters<NonNullable<ConferenceContextValue['slots']['renderUserPicker']>>[0]) => (
			<ConferenceUserPicker {...props} rid={room.rid} />
		),
		[room.rid],
	);

	const value = useMemo(
		(): ConferenceContextValue => ({
			callId,
			call,
			room: {
				rid: room.rid,
				tmid: room.tmid,
				name: room.name,
				type: room.type,
				loading: room.loading,
				error: failureFor(room.error),
				retry: () => void room.retry(),
				chatAccess: room.chatAccess,
				unread: {
					count: showUnread ? unreadCount.total : 0,
					// `hideUnreadStatus` is the reader saying they do not want to be told about this room, and the
					// sidebar honours it for exactly this kind of mark — so the dot on the chat button honours it too.
					hasUnseenActivity: Boolean(subscription?.alert) && !subscription?.hideUnreadStatus,
					variant: unreadVariant,
					title: unreadTitle,
				},
			},
			session: {
				url: conference.url,
				embedded,
				joined: conference.joined,
				loading: conference.loading,
				error: failureFor(conference.error),
				retry: conference.retry,
				// Pexip cannot be told which camera or microphone to use, so there is nothing to ask before the
				// call — only a button between the reader and the one they already said yes to.
				autoJoin: isPexip,
				// Pexip's chat is what this window is opened for, so it sits on the side the reader reads from.
				panelDock: isPexip ? 'start' : 'end',
				providerOwnsChatToggle: provider.features.has('chat'),
				providerOwnsMembersToggle: provider.features.has('participants'),
			},
			actions,
			slots: {
				// Built here, and rendered inside this very provider — so it reads the call from context rather than
				// being handed a second copy of it through props.
				chat: <ConferenceChat />,
				renderMemberStatus,
				renderUserPicker,
				loading: <PageLoading />,
				unauthorized: <ConferenceUnauthorizedPage />,
				joinRefused: <ConferencePageError />,
				preflightMedia: conferencePreflightMedia,
			},
			viewer: { uid, useRealName, displayAvatars, canRingUsers },
			thread,
			panel,
			provider,
		}),
		[
			actions,
			call,
			callId,
			conference,
			canRingUsers,
			displayAvatars,
			embedded,
			isPexip,
			panel,
			provider,
			renderMemberStatus,
			renderUserPicker,
			room,
			uid,
			useRealName,
			showUnread,
			subscription,
			thread,
			unreadCount.total,
			unreadTitle,
			unreadVariant,
		],
	);

	const conferenceWindow = <ConferenceContext.Provider value={value}>{children}</ConferenceContext.Provider>;

	if (!EmbeddedCallProvider) {
		return conferenceWindow;
	}

	return (
		<Suspense fallback={<PageLoading />}>
			<EmbeddedCallProvider callId={callId} connect={conference.joined && embedded} preferences={callPreferences} onEnded={leaveNow}>
				{conferenceWindow}
			</EmbeddedCallProvider>
		</Suspense>
	);
};

export default ConferenceProvider;
