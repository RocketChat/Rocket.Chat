import { useStableCallback, useStableArray } from '@rocket.chat/fuselage-hooks';
import { usePermission, useSetting, useUser } from '@rocket.chat/ui-contexts';
import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import {
	useVideoConfDispatchOutgoing,
	useVideoConfIsCalling,
	useVideoConfIsRinging,
	useVideoConfLoadCapabilities,
	useVideoConfStartCall,
	useVideoConfWindowEnabled,
} from '@rocket.chat/ui-video-conf';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { buildVideoCallMenuItems } from '../../components/VideoCallMenu/buildVideoCallMenuItems';
import VideoCallMenu from '../../components/VideoCallMenu/VideoCallMenu';
import { useRoom } from '../../views/room/contexts/RoomContext';
import { CALLS_TOOLBOX_TAB_ID } from '../../views/room/contextualBar/VideoConference/Calls/callsToolboxTab';
import { useCallsTabs } from '../../views/room/contextualBar/VideoConference/Calls/useCallsTabs';
import { useVideoCallStartRefusal } from '../../views/room/contextualBar/VideoConference/hooks/useVideoCallStartRefusal';
import { useVideoConfWarning } from '../../views/room/contextualBar/VideoConference/hooks/useVideoConfWarning';

export const useVideoCallRoomAction = () => {
	const { t } = useTranslation();
	const room = useRoom();
	const user = useUser();

	const ownUser = room.uids?.length === 1 || false;

	const permittedToCallManagement = usePermission('call-management', room._id);

	const dispatchWarning = useVideoConfWarning();
	const dispatchPopup = useVideoConfDispatchOutgoing();
	const startCall = useVideoConfStartCall();
	const preflight = useVideoConfWindowEnabled();
	const loadCapabilities = useVideoConfLoadCapabilities();
	const isCalling = useVideoConfIsCalling();
	const isRinging = useVideoConfIsRinging();

	const enabledForDMs = useSetting('VideoConf_Enable_DMs', true);
	const enabledForChannels = useSetting('VideoConf_Enable_Channels', true);
	const enabledForTeams = useSetting('VideoConf_Enable_Teams', true);
	const enabledForGroups = useSetting('VideoConf_Enable_Groups', true);
	const enabledForLiveChat = useSetting('Omnichannel_call_provider', 'default-provider') === 'default-provider';

	const groups = useStableArray(
		[
			enabledForDMs && 'direct',
			enabledForDMs && 'direct_multiple',
			enabledForGroups && 'group',
			enabledForLiveChat && 'live',
			enabledForTeams && 'team',
			enabledForChannels && 'channel',
		].filter((group): group is RoomToolboxActionConfig['groups'][number] => !!group),
	);

	const visible = groups.length > 0;
	const { tabs } = useCallsTabs();
	const allowed = visible && permittedToCallManagement && (!user?.username || !room.muted?.includes(user.username)) && !ownUser;
	const startRefusal = useVideoCallStartRefusal();

	const handleOpenVideoConf = useStableCallback(async () => {
		if (isCalling || isRinging) {
			return;
		}

		try {
			// Still asked for, because it is what fails when no provider is available — that error belongs here,
			// before a window opens, not inside one.
			await loadCapabilities();

			// The call window asks before it starts anything, so a popup asking the same thing first is one
			// confirmation too many. Without a preflight to ask, the popup is still where mic and camera are set.
			if (preflight) {
				startCall(room._id);
				return;
			}

			dispatchPopup({ rid: room._id });
		} catch (error: any) {
			dispatchWarning(error.error);
		}
	});

	const start = useStableCallback(() => {
		void handleOpenVideoConf();
	});

	return useMemo((): RoomToolboxActionConfig | undefined => {
		const item = {
			id: 'start-video-call',
			title: 'Video_call',
			icon: 'video',
			featured: true,
			order: 1,
			groups,
		} as const;

		if (!tabs.length) {
			return allowed ? { ...item, action: start, disabled: !!startRefusal, tooltip: startRefusal } : undefined;
		}

		// Members who may not start still reach the room's calls through the menu, which then offers nothing to start.
		const canStart = allowed && !startRefusal;

		return {
			...item,
			...(canStart && { action: start }),
			alwaysRenderToolboxItem: true,
			renderToolboxItem: ({ id, title, icon, className, toolbox }) => (
				<VideoCallMenu
					key={id}
					title={t(title)}
					icon={icon}
					className={className}
					onStart={canStart ? start : undefined}
					items={buildVideoCallMenuItems({
						canStart,
						tabs,
						onStart: start,
						onOpenTab: (tab) => toolbox.openTab(CALLS_TOOLBOX_TAB_ID, tab),
						t,
					})}
				/>
			),
		};
	}, [tabs, allowed, groups, startRefusal, start, t]);
};
