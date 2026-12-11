import { useRouteParameter } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import type { Draft } from './useDrafts';
import { useIsOpenedRoom } from '../../lib/RoomManager';
import type { RoomListRowProps } from '../RoomList/RoomListRow';
import SidebarItemTemplateWithData from '../RoomList/SidebarItemTemplateWithData';

type DraftRowProps = Pick<RoomListRowProps, 'data' | 'videoConfActions'> & {
	draft: Draft;
};

const DraftRow = ({ data, draft, videoConfActions }: DraftRowProps) => {
	const { t, showAvatar, formatTime, userId } = data;
	const roomOpened = useIsOpenedRoom(draft.room.rid);
	const tab = useRouteParameter('tab');
	const context = useRouteParameter('context');
	const openedThreadId = tab === 'thread' ? context : undefined;

	return (
		<SidebarItemTemplateWithData
			viewMode='extended'
			showAvatar={showAvatar}
			formatTime={formatTime}
			selected={roomOpened && draft.tmid === openedThreadId}
			t={t}
			room={draft.room}
			draft={draft}
			videoConfActions={videoConfActions}
			userId={userId}
		/>
	);
};

export default memo(DraftRow);
