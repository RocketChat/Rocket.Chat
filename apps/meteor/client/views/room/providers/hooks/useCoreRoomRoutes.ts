import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { lazy } from 'react';

import { MemberListRouter } from '../..';
import MediaCallHistoryContextualbarRoom from '../../../mediaCallHistory/MediaCallHistoryContextualbarRoom';
import { CALLS_TOOLBOX_TAB_ID } from '../../contextualBar/VideoConference/Calls/callsToolboxTab';

const CallsContextualbarWithData = lazy(() => import('../../contextualBar/VideoConference/Calls/CallsContextualbarWithData'));

const mediaCallHistoryRoute: RoomToolboxActionConfig = {
	id: 'media-call-history',
	title: 'Call_Information',
	tabComponent: MediaCallHistoryContextualbarRoom,
	icon: 'info-circled',
	groups: ['direct'],
};

// Lets anyone who can see a message open its author's profile, even where the member list is hidden.
const userInfoRoute: RoomToolboxActionConfig = {
	id: 'user-info',
	title: 'User_Info',
	tabComponent: MemberListRouter,
	icon: 'user',
	groups: ['channel', 'group', 'team'],
};

// Opened from the entries of the video call button's menu.
const callsRoute: RoomToolboxActionConfig = {
	id: CALLS_TOOLBOX_TAB_ID,
	title: 'Calls',
	tabComponent: CallsContextualbarWithData,
	icon: 'phone',
	groups: ['channel', 'group', 'team', 'direct', 'direct_multiple'],
};

const coreRoomRoutes = [mediaCallHistoryRoute, userInfoRoute, callsRoute];

// This isn't really a proper hook, but it could be extended in the future
// So we're maitaning the same pattern as `useCoreRoomActions`
export const useCoreRoomRoutes = (): Array<RoomToolboxActionConfig> => {
	return coreRoomRoutes;
};
