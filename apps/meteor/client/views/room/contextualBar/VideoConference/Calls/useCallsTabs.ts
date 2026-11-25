import { isRoomFederated } from '@rocket.chat/core-typings';
import { useHasLicenseModule } from '@rocket.chat/ui-client';
import { useVideoConfWindowEnabled } from '@rocket.chat/ui-video-conf';
import { useMemo } from 'react';

import type { CallsTab } from './callsToolboxTab';
import { useRoom } from '../../../contexts/RoomContext';
import { useEmbeddedVideoConfProvider } from '../hooks/useEmbeddedVideoConfProvider';

/**
 * The tabs of the open room's calls panel: its conference links, with a provider that runs calls inside Rocket.Chat,
 * and its call history, with a license that includes it. An omnichannel room has neither. Without `enabled`, there is
 * none, and the provider is not asked.
 */
export const useCallsTabs = (enabled = true): readonly CallsTab[] => {
	const room = useRoom();
	const conferenceWindowEnabled = useVideoConfWindowEnabled();
	const { data: historyLicensed = false } = useHasLicenseModule('videoconference-enterprise');

	const servesRoom = enabled && room.t !== 'l';
	const offersLinks = useEmbeddedVideoConfProvider(servesRoom && conferenceWindowEnabled);
	const offersHistory = servesRoom && historyLicensed && !isRoomFederated(room);

	return useMemo(
		(): CallsTab[] => [...(offersLinks ? (['links'] as const) : []), ...(offersHistory ? (['history'] as const) : [])],
		[offersLinks, offersHistory],
	);
};
