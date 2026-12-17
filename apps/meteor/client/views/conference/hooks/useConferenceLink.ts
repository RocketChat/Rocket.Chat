import { useConnectionStatus, useEndpoint, usePermission, useRouter, useStream } from '@rocket.chat/ui-contexts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { videoConferenceQueryKeys } from '../../../lib/queryKeys';
import { retryUnlessRefused } from '../lib/retryUnlessRefused';
import { useRoomSubscriptionQuery } from './useRoomSubscriptionQuery';
import { useStartConferenceMutation } from './useStartConferenceMutation';

/**
 * The conference link at `url`, and the start of its conference. Once a conference runs from it, the window moves
 * to that call. The link is read again whenever its room announces a conference, and once each time the room
 * starts being watched.
 */
export const useConferenceLink = (url: string) => {
	const router = useRouter();
	const queryClient = useQueryClient();
	const getLink = useEndpoint('GET', '/v1/video-conference.rooms.info');
	const startLink = useEndpoint('POST', '/v1/video-conference.rooms.start');
	const getCapabilities = useEndpoint('GET', '/v1/video-conference.capabilities');
	const subscribeToNotifyRoom = useStream('notify-room');
	const { connected } = useConnectionStatus();
	const canRingUsers = usePermission('videoconf-ring-users');

	const {
		data: link,
		isPending: isLinkPending,
		error: linkError,
		refetch,
	} = useQuery({
		queryKey: videoConferenceQueryKeys.persistentRoom(url),
		queryFn: () => getLink({ url }),
		retry: retryUnlessRefused,
	});

	const rid = link?.room.rid;
	const ongoingCallId = link?.room.ongoingCallId;
	const canStart = link?.canStart === true;

	// Subscribed per connection: one lost with the socket leaves the page watching nothing.
	useEffect(() => {
		if (!rid || !connected) {
			return;
		}

		const queryKey = videoConferenceQueryKeys.persistentRoom(url);
		const readAgain = () => void queryClient.invalidateQueries({ queryKey });
		const stop = subscribeToNotifyRoom(`${rid}/videoconf`, readAgain);

		// A conference started before the subscription was in place was announced to nobody here.
		readAgain();

		return stop;
	}, [rid, connected, url, queryClient, subscribeToNotifyRoom]);

	const {
		data: capabilities,
		isPending: isCapabilitiesPending,
		error: capabilitiesError,
		refetch: refetchCapabilities,
	} = useQuery({
		queryKey: videoConferenceQueryKeys.capabilities(),
		queryFn: async () => (await getCapabilities()).capabilities,
		enabled: canStart,
	});

	const { data: subscription, isPending: isSubscriptionPending } = useRoomSubscriptionQuery(canStart ? rid : undefined);

	const {
		mutate,
		isPending: starting,
		error: startError,
		reset: resetStart,
	} = useStartConferenceMutation(
		async ({ ring }) => {
			if (!link) {
				throw new Error('error-invalid-conference-room');
			}

			return (await startLink({ conferenceRoomId: link.room._id, allowRinging: ring })).data;
		},
		// A link always starts a group conference.
		{ isDirect: false },
	);

	// Left to a start running here, which moves the window once it has joined.
	useEffect(() => {
		if (ongoingCallId && !starting) {
			router.navigate({ name: 'conference', params: { id: ongoingCallId } }, { replace: true });
		}
	}, [ongoingCallId, starting, router]);

	return {
		title: link?.room.title ?? '',
		canStart,
		/** Why no conference can start from the link at all, while none runs from it. */
		unavailableReason: ongoingCallId ? undefined : link?.reason,
		/** A DM rings its other members, a one-to-one DM once the starter is in the call; a channel or a team announces the call instead. */
		canRing: subscription?.t === 'd' && canRingUsers,
		capabilities: capabilities ?? {},
		/** Whether there is nothing to show yet, including while the window moves to the live conference. */
		loading: isLinkPending || (!!ongoingCallId && !starting) || (canStart && (isCapabilitiesPending || isSubscriptionPending)),
		error: linkError ?? capabilitiesError,
		retry: () => {
			void refetch();
			if (capabilitiesError) {
				void refetchCapabilities();
			}
		},
		starting,
		startError,
		resetStart,
		start: ({ state, ring }: Parameters<typeof mutate>[0]) => mutate({ state, ring }),
	};
};
