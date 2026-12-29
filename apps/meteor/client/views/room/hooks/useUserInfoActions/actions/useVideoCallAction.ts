import type { IUser } from '@rocket.chat/core-typings';
import {
	useTranslation,
	useUserRoom,
	useUserId,
	useUserSubscriptionByName,
	useSetting,
	usePermission,
	useUserCard,
	useEndpoint,
} from '@rocket.chat/ui-contexts';
import {
	useVideoConfDispatchOutgoing,
	useVideoConfIsCalling,
	useVideoConfIsRinging,
	useVideoConfLoadCapabilities,
	useVideoConfStartCall,
	useVideoConfWindowEnabled,
} from '@rocket.chat/ui-video-conf';
import { useMemo } from 'react';

import { useFederatedVideoCallsEnabled } from '../../../../../hooks/useFederatedVideoCallsEnabled';
import { federationAllowsVideoCall, federationAllowsVideoCallWith } from '../../../../../lib/videoConference/federatedVideoCalls';
import { useVideoConfWarning } from '../../../contextualBar/VideoConference/hooks/useVideoConfWarning';
import type { UserInfoAction } from '../useUserInfoActions';

export const useVideoCallAction = (user: Pick<IUser, '_id' | 'username' | 'federated'>): UserInfoAction | undefined => {
	const t = useTranslation();
	const usernameSubscription = useUserSubscriptionByName(user.username ?? '');
	const room = useUserRoom(usernameSubscription?.rid || '');
	const { closeUserCard } = useUserCard();

	const loadCapabilities = useVideoConfLoadCapabilities();
	const dispatchWarning = useVideoConfWarning();
	const dispatchPopup = useVideoConfDispatchOutgoing();
	const startCall = useVideoConfStartCall();
	const isCalling = useVideoConfIsCalling();
	const isRinging = useVideoConfIsRinging();
	const ownUserId = useUserId();
	const conferenceWindowEnabled = useVideoConfWindowEnabled();
	const federatedCallsEnabled = useFederatedVideoCallsEnabled();

	const enabledForDMs = useSetting('VideoConf_Enable_DMs');
	const permittedToCallManagement = usePermission('call-management', room?._id);
	const canCreateDirectMessage = usePermission('create-d');
	const createDirectMessage = useEndpoint('POST', '/v1/im.create');

	const videoCallOption = useMemo<UserInfoAction | undefined>(() => {
		const action = async (): Promise<void> => {
			if (isCalling || isRinging || !user.username) {
				return;
			}

			try {
				await loadCapabilities();
				closeUserCard();

				// A call placed from a card is about the person, not the room, so a missing DM is created on the way
				// (im.create also returns the existing room when the subscription simply hasn't resolved yet).
				const rid = room?._id ?? (await createDirectMessage({ username: user.username })).room.rid;

				if (conferenceWindowEnabled) {
					startCall(rid);
					return;
				}

				dispatchPopup({ rid });
			} catch (error: any) {
				dispatchWarning(error.error);
			}
		};

		// Without a DM, the entry is only offered to someone a DM can be created with: im.create needs a username. A
		// federated user's DM is federated too, so they are offered the call only where their DM could hold one.
		const hasCallableRoom = room
			? federationAllowsVideoCall(room, federatedCallsEnabled)
			: canCreateDirectMessage &&
				!!user.username &&
				federationAllowsVideoCallWith({ username: user.username, federated: user.federated }, federatedCallsEnabled);

		const shouldShowStartCall =
			hasCallableRoom && user._id !== ownUserId && enabledForDMs && permittedToCallManagement && !isCalling && !isRinging;

		return shouldShowStartCall
			? {
					type: 'communication',
					title: t('Video_call'),
					icon: 'video',
					onClick: () => {
						void action();
					},
				}
			: undefined;
	}, [
		room,
		user._id,
		user.username,
		user.federated,
		canCreateDirectMessage,
		ownUserId,
		enabledForDMs,
		permittedToCallManagement,
		isCalling,
		isRinging,
		conferenceWindowEnabled,
		federatedCallsEnabled,
		t,
		startCall,
		dispatchPopup,
		dispatchWarning,
		closeUserCard,
		loadCapabilities,
		createDirectMessage,
	]);

	return videoCallOption;
};
