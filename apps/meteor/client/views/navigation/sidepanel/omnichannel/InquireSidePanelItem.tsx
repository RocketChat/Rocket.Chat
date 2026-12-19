import { isOmnichannelRoom, LivechatInquiryStatus } from '@rocket.chat/core-typings';
import { SidebarItemIcon } from '@rocket.chat/fuselage';
import { RoomAvatar } from '@rocket.chat/ui-avatar';
import { useUserId } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { OmnichannelRoomIcon } from '../../../../components/RoomIcon/OmnichannelRoomIcon';
import type { LivechatInquiryLocalRecord } from '../../../../hooks/useLivechatInquiryStore';
import { roomCoordinator } from '../../../../lib/rooms/roomCoordinator';
import { isIOsDevice } from '../../../../lib/utils/isIOsDevice';
import { normalizeMessagePreview } from '../../../../lib/utils/normalizeMessagePreview/normalizeMessagePreview';
import { useOmnichannelPriorities } from '../../../omnichannel/hooks/useOmnichannelPriorities';
import SidePanelMessagePreview from '../layout/SidePanelMessagePreview';
import SidePanelItem from '../SidepanelItem';
import RoomMenu from '../SidepanelItem/RoomMenu';
import SidePanelOmnichannelBadges from './SidePanelOmnichannelBadges';

export type InquireSidePanelItemProps = {
	room: LivechatInquiryLocalRecord;
	openedRoom?: string;
};

const InquireSidePanelItem = ({ room, openedRoom, ...props }: InquireSidePanelItemProps) => {
	const { t } = useTranslation();
	const isAnonymous = !useUserId();

	const highlighted = Boolean(room.alert);
	const { alert, rid, t: type } = room;

	const time = 'lastMessage' in room ? room.lastMessage?.ts : undefined;
	const preview = room.lastMessage && normalizeMessagePreview(room.lastMessage, t);
	const message = room.lastMessage && preview && `${room.lastMessage.u.name || room.lastMessage.u.username}: ${preview}`;
	const title = roomCoordinator.getRoomName(room.t, room) || '';
	const href = roomCoordinator.getRouteLink(room.t, room) || '';

	const badges = <>{isOmnichannelRoom(room) && <SidePanelOmnichannelBadges room={room} />}</>;

	const isQueued = room.status === LivechatInquiryStatus.QUEUED;
	const { enabled: isPriorityEnabled } = useOmnichannelPriorities();

	const menu =
		!isIOsDevice && !isAnonymous && (!isQueued || (isQueued && isPriorityEnabled)) ? (
			<RoomMenu
				key={rid}
				alert={alert}
				rid={rid}
				roomOpen={rid === openedRoom}
				type={type}
				name={title}
				hideDefaultOptions={isQueued}
				href={href || undefined}
			/>
		) : undefined;

	return (
		<SidePanelItem
			href={href}
			selected={rid === openedRoom}
			title={title}
			avatar={<RoomAvatar size='x20' room={{ ...room, _id: room.rid || room._id, type: room.t }} />}
			icon={
				room.source && (
					<SidebarItemIcon icon={<OmnichannelRoomIcon placement='sidebar' source={room.source} status={room.v.status} size='x20' />} />
				)
			}
			unread={highlighted}
			time={time}
			subtitle={message ? <SidePanelMessagePreview>{message}</SidePanelMessagePreview> : null}
			badges={badges}
			menu={menu}
			{...props}
		/>
	);
};

export default memo(InquireSidePanelItem);
