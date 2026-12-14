import { Badge, IconButton, SidebarCollapseGroup, SidebarCollapseGroupMenu } from '@rocket.chat/fuselage';
import { useDeferredMenuMount } from '@rocket.chat/ui-client';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import CategoryMenu from '../categories/CategoryMenu';
import type { SidebarRoomListGroup } from '../hooks/useRoomList';
import { useUnreadDisplay } from '../hooks/useUnreadDisplay';

type RoomListCollapserProps = {
	group: SidebarRoomListGroup;
	canMoveUp: boolean;
	canMoveDown: boolean;
	onMoveUp: () => void;
	onMoveDown: () => void;
	onClick: () => void;
	noncollapsible?: boolean;
	dragging?: boolean;
} & Omit<HTMLAttributes<HTMLDivElement>, 'onClick' | 'onKeyDown' | 'onToggle'>;

const RoomListCollapser = ({
	group,
	canMoveUp,
	canMoveDown,
	onMoveUp,
	onMoveDown,
	onClick,
	noncollapsible,
	...props
}: RoomListCollapserProps) => {
	const { t } = useTranslation();
	const { mounted: menuVisibility, requestMount, mountNow } = useDeferredMenuMount();
	const { unreadTitle, unreadVariant, showUnread, unreadCount } = useUnreadDisplay(group.unreadInfo);

	const title = group.translateTitle ? t(group.title) : group.title;
	// The Unread group can neither be reordered nor hold unread options, so it has nothing to open a menu for.
	const hasMenu = group.key !== 'Unread';
	const toggleLabel = group.collapsed ? t('Expand_group', { group: title }) : t('Collapse_group', { group: title });

	return (
		<SidebarCollapseGroup
			title={title}
			role='listitem'
			empty={group.empty}
			expanded={!group.collapsed}
			noncollapsible={noncollapsible}
			badge={
				showUnread ? (
					<Badge variant={unreadVariant} title={unreadTitle} aria-label={unreadTitle} role='status'>
						{unreadCount.total}
					</Badge>
				) : undefined
			}
			menu={
				hasMenu ? (
					<SidebarCollapseGroupMenu>
						{menuVisibility ? (
							<CategoryMenu
								category={group.category}
								groupKey={group.key}
								showUnreads={group.showUnreads}
								keepUnreadsOnTop={group.keepUnreadsOnTop}
								canMoveUp={canMoveUp}
								canMoveDown={canMoveDown}
								onMoveUp={onMoveUp}
								onMoveDown={onMoveDown}
							/>
						) : (
							<IconButton tabIndex={-1} aria-hidden size='mini' icon='kebab' onPointerDown={mountNow} />
						)}
					</SidebarCollapseGroupMenu>
				) : undefined
			}
			aria-label={noncollapsible ? undefined : toggleLabel}
			onFocus={mountNow}
			onPointerEnter={requestMount}
			onToggle={onClick}
			{...props}
		/>
	);
};

export default RoomListCollapser;
