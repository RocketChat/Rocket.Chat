import { isRoomFederated } from '@rocket.chat/core-typings';
import { useStableArray } from '@rocket.chat/fuselage-hooks';
import { useHasLicenseModule } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { useContext, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { RoomContext } from '../../views/room/contexts/RoomContext';
import { CALLS_TOOLBOX_TAB_ID } from '../../views/room/contextualBar/VideoConference/Calls/callsToolboxTab';

/** The call history in the room's kebab menu, for the types of room that have no video call button to reach it from. */
export const useCallsRoomAction = () => {
	const { data: licensed = false } = useHasLicenseModule('videoconference-enterprise');
	const room = useContext(RoomContext)?.room;
	const federated = room ? isRoomFederated(room) : false;
	const { t } = useTranslation();

	const enabledForDMs = useSetting('VideoConf_Enable_DMs', true);
	const enabledForChannels = useSetting('VideoConf_Enable_Channels', true);
	const enabledForTeams = useSetting('VideoConf_Enable_Teams', true);
	const enabledForGroups = useSetting('VideoConf_Enable_Groups', true);

	const groups = useStableArray(
		[
			!enabledForDMs && 'direct',
			!enabledForDMs && 'direct_multiple',
			!enabledForGroups && 'group',
			!enabledForTeams && 'team',
			!enabledForChannels && 'channel',
		].filter((group): group is RoomToolboxActionConfig['groups'][number] => !!group),
	);

	return useMemo((): RoomToolboxActionConfig | undefined => {
		if (!licensed || !groups.length) {
			return undefined;
		}

		return {
			id: CALLS_TOOLBOX_TAB_ID,
			groups,
			icon: 'phone',
			title: 'Calls',
			...(federated && {
				tooltip: t('core.Video_Call_unavailable_for_this_type_of_room'),
				disabled: true,
			}),
			order: 999,
		};
	}, [licensed, groups, federated, t]);
};
