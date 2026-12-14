import { isRoomFederated } from '@rocket.chat/core-typings';
import { useHasLicenseModule } from '@rocket.chat/ui-client';
import { useVideoConfWindowEnabled } from '@rocket.chat/ui-video-conf';
import { useMemo } from 'react';

import { useRoom } from '../../../contexts/RoomContext';
import { useEmbeddedVideoConfProvider } from '../hooks/useEmbeddedVideoConfProvider';
import { useVideoCallsEnabledForRoomType } from '../hooks/useVideoCallsEnabledForRoomType';
import type { CallsTab } from './callsToolboxTab';

/**
 * The tabs of the open room's calls panel, and whether they are still being worked out. Links need video calls on for
 * the room's type and a provider that runs calls inside Rocket.Chat; the history needs only a license that includes it.
 * An omnichannel room has neither.
 */
export const useCallsTabs = (): { tabs: readonly CallsTab[]; isPending: boolean } => {
	const room = useRoom();
	const conferenceWindowEnabled = useVideoConfWindowEnabled();
	const callsEnabled = useVideoCallsEnabledForRoomType(room);
	const { data: historyLicensed = false, isPending: licensePending } = useHasLicenseModule('videoconference-enterprise');

	const omnichannel = room.t === 'l';
	const { embedded, isPending: providerPending } = useEmbeddedVideoConfProvider(!omnichannel && callsEnabled && conferenceWindowEnabled);
	const offersHistory = !omnichannel && historyLicensed && !isRoomFederated(room);
	const isPending = providerPending || (!omnichannel && licensePending);

	const tabs = useMemo(
		(): CallsTab[] => [...(embedded ? (['links'] as const) : []), ...(offersHistory ? (['history'] as const) : [])],
		[embedded, offersHistory],
	);

	return { tabs, isPending };
};
