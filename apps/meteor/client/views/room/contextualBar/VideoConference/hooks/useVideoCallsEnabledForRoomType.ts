import type { IRoom } from '@rocket.chat/core-typings';
import { useSetting } from '@rocket.chat/ui-contexts';

import { getRoomGroup } from '../../../lib/getRoomGroup';

/** Whether the workspace settings allow video calls in rooms of this room's type. Omnichannel rooms are not covered. */
export const useVideoCallsEnabledForRoomType = (room: IRoom): boolean => {
	const enabledForDMs = useSetting('VideoConf_Enable_DMs', true);
	const enabledForChannels = useSetting('VideoConf_Enable_Channels', true);
	const enabledForTeams = useSetting('VideoConf_Enable_Teams', true);
	const enabledForGroups = useSetting('VideoConf_Enable_Groups', true);

	switch (getRoomGroup(room)) {
		case 'direct':
		case 'direct_multiple':
			return enabledForDMs;
		case 'channel':
			return enabledForChannels;
		case 'group':
			return enabledForGroups;
		case 'team':
			return enabledForTeams;
		default:
			return false;
	}
};
