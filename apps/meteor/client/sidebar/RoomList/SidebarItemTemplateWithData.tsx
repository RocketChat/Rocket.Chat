import { isOmnichannelRoom } from '@rocket.chat/core-typings';
import { Icon, IconButton, SidebarItemActions } from '@rocket.chat/fuselage';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useLayout } from '@rocket.chat/ui-contexts';
import type { TFunction } from 'i18next';
import type { AllHTMLAttributes } from 'react';
import { memo, useMemo } from 'react';

import { RoomIcon, useRoomIconLabel } from '../../components/RoomIcon';
import RoomListItem from '../../components/RoomListItem/RoomListItem';
import type { RoomListItemViewMode } from '../../components/RoomListItem/RoomListItem';
import { useUserStatusTooltip } from '../../hooks/useUserStatusTooltip';
import { roomCoordinator } from '../../lib/rooms/roomCoordinator';
import { getSubscriptionDraft } from '../../lib/utils/getSubscriptionDraft';
import { getUidDirectMessage } from '../../lib/utils/getUidDirectMessage';
import { isIOsDevice } from '../../lib/utils/isIOsDevice';
import { getMessagePreview } from '../../lib/utils/normalizeMessagePreview/getMessagePreview';
import { useOmnichannelPriorities } from '../../views/omnichannel/hooks/useOmnichannelPriorities';
import SidebarItemBadges from '../badges/SidebarItemBadges';
import { useUnreadDisplay } from '../hooks/useUnreadDisplay';
import RoomMenu from '../RoomMenu';
import ScheduledMessagesIndicator from './ScheduledMessagesIndicator';

export type RoomListRowDraft = {
	/** Absent for the room's own draft. */
	tmid?: string;
	text: string;
};

type RoomListRowProps = {
	t: TFunction;
	viewMode: RoomListItemViewMode;
	showAvatar: boolean;
	formatTime: (time: Date | string) => string;
	openedRoom?: string;
	isAnonymous?: boolean;
	userId?: string;

	room: SubscriptionWithRoom;
	/** The unfinished message this row stands for: it opens where the message is and previews it. */
	draft?: RoomListRowDraft;
	id?: string;
	/* @deprecated */
	style?: AllHTMLAttributes<HTMLElement>['style'];

	selected?: boolean;
	dragging?: boolean;

	videoConfActions?: {
		[action: string]: () => void;
	};
};

const SidebarItemTemplateWithData = ({
	room,
	draft,
	id,
	selected,
	dragging,
	style,
	viewMode,
	showAvatar,
	formatTime,
	t,
	isAnonymous,
	videoConfActions,
	userId,
}: RoomListRowProps) => {
	const { sidebar } = useLayout();

	const roomHref = roomCoordinator.getRouteLink(room.t, room) || '';
	const href = draft?.tmid && roomHref ? `${roomHref}/thread/${draft.tmid}` : roomHref;
	const title = roomCoordinator.getRoomName(room.t, room) || '';

	const dmUserId = getUidDirectMessage(room, userId);
	const dmStatusTooltipHandlers = useUserStatusTooltip(dmUserId, title);

	const { unreadTitle, showUnread, unreadCount, highlightUnread: highlighted } = useUnreadDisplay(room);

	const { lastMessage, unread = 0, alert, rid, t: type, cl } = room;

	const isIncomingCall = Boolean(videoConfActions);
	const iconLabel = useRoomIconLabel(room, isIncomingCall);

	const isThreadDraft = draft ? Boolean(draft.tmid) : !room.draft;
	const titleIcon = (
		<>
			{(draft || getSubscriptionDraft(room)) && <Icon name='pencil' size='x12' title={isThreadDraft ? t('Thread_draft') : t('Draft')} />}
			<ScheduledMessagesIndicator rid={rid} />
		</>
	);

	const actions = useMemo(
		() =>
			videoConfActions && (
				<SidebarItemActions>
					<IconButton
						onClick={videoConfActions.acceptCall}
						size='mini'
						variant='secondary-success'
						icon='phone'
						aria-label={t('Accept_Call')}
					/>
					<IconButton
						onClick={videoConfActions.rejectCall}
						size='mini'
						variant='secondary-danger'
						icon='phone-off'
						aria-label={t('Reject_call')}
					/>
				</SidebarItemActions>
			),
		[t, videoConfActions],
	);

	const isQueued = isOmnichannelRoom(room) && room.status === 'queued';
	const { enabled: isPriorityEnabled } = useOmnichannelPriorities();

	const message = viewMode === 'extended' && (draft?.text || getMessagePreview(room, lastMessage, t));
	const subtitle = message ? <span className='message-body--unstyled'>{message}</span> : null;

	return (
		<RoomListItem
			id={id}
			room={room}
			viewMode={viewMode}
			showAvatar={showAvatar}
			data-unread={highlighted}
			highlighted={highlighted}
			selected={selected}
			dragging={dragging}
			aria-current={selected ? 'page' : undefined}
			href={href}
			onClick={() => {
				if (!selected) sidebar.toggle();
			}}
			aria-label={showUnread ? t('__unreadTitle__from__roomTitle__', { unreadTitle, roomTitle: title }) : title}
			title={title}
			timeLabel={viewMode === 'extended' && lastMessage?.ts ? formatTime(lastMessage.ts) : undefined}
			subtitle={subtitle}
			icon={<RoomIcon room={room} placement='sidebar' size='x20' isIncomingCall={isIncomingCall} />}
			iconLabel={iconLabel}
			titleIcon={titleIcon}
			style={style}
			badges={<SidebarItemBadges room={room} roomTitle={title} />}
			actions={actions}
			menu={
				!isIOsDevice && !isAnonymous && (!isQueued || (isQueued && isPriorityEnabled)) ? (
					<RoomMenu
						alert={alert}
						threadUnread={unreadCount.threads > 0}
						rid={rid}
						unread={!!unread}
						roomOpen={selected}
						type={type}
						cl={cl}
						name={title}
						hideDefaultOptions={isQueued}
					/>
				) : undefined
			}
			{...dmStatusTooltipHandlers}
		/>
	);
};

function safeDateNotEqualCheck(a: Date | string | undefined, b: Date | string | undefined): boolean {
	if (!a || !b) {
		return a !== b;
	}
	return new Date(a).toISOString() !== new Date(b).toISOString();
}

const keys: (keyof RoomListRowProps)[] = [
	'id',
	'style',
	'viewMode',
	'showAvatar',
	'formatTime',
	'selected',
	'dragging',
	't',
	'videoConfActions',
];

export default memo(SidebarItemTemplateWithData, (prevProps, nextProps) => {
	if (keys.some((key) => prevProps[key] !== nextProps[key])) {
		return false;
	}

	if (prevProps.room === nextProps.room) {
		return true;
	}

	if (prevProps.room._id !== nextProps.room._id) {
		return false;
	}
	if (prevProps.draft !== nextProps.draft) {
		return false;
	}
	if (prevProps.room._updatedAt?.toISOString() !== nextProps.room._updatedAt?.toISOString()) {
		return false;
	}
	if (safeDateNotEqualCheck(prevProps.room.lastMessage?._updatedAt, nextProps.room.lastMessage?._updatedAt)) {
		return false;
	}
	if (prevProps.room.lastMessage?.msg !== nextProps.room.lastMessage?.msg) {
		return false;
	}
	if (prevProps.room.alert !== nextProps.room.alert) {
		return false;
	}
	if (prevProps.room.draft !== nextProps.room.draft) {
		return false;
	}
	if (prevProps.room.threadDrafts !== nextProps.room.threadDrafts) {
		return false;
	}
	if (isOmnichannelRoom(prevProps.room) && isOmnichannelRoom(nextProps.room) && prevProps.room?.v?.status !== nextProps.room?.v?.status) {
		return false;
	}
	if (prevProps.room.teamMain !== nextProps.room.teamMain) {
		return false;
	}

	if (
		isOmnichannelRoom(prevProps.room) &&
		isOmnichannelRoom(nextProps.room) &&
		prevProps.room.priorityWeight !== nextProps.room.priorityWeight
	) {
		return false;
	}

	return true;
});
