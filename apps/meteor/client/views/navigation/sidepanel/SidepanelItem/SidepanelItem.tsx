import {
	IconButton,
	SidebarItem,
	SidebarItemAvatarWrapper,
	SidebarItemCol,
	SidebarItemContent,
	SidebarItemLink,
	SidebarItemMenu,
	SidebarItemRow,
	SidebarItemTimestamp,
	SidebarItemTitle,
} from '@rocket.chat/fuselage';
import { useShortTimeAgo } from '@rocket.chat/ui-client';
import { useLayout } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { memo, useState } from 'react';

export type SidePanelItemProps = {
	href: string;
	selected: boolean;
	title: string;
	titleIcon?: ReactNode;
	avatar: ReactNode;
	icon: ReactNode;
	unread: boolean;
	time?: Date;
	subtitle: ReactNode;
	parentRoom?: ReactNode;
	badges?: ReactNode;
	menu?: ReactNode;
};

const SidePanelItem = ({
	href,
	selected,
	title,
	titleIcon,
	avatar,
	icon,
	unread,
	time,
	subtitle,
	parentRoom,
	badges,
	menu,
	...props
}: SidePanelItemProps) => {
	const { sidebar } = useLayout();
	const formatDate = useShortTimeAgo();
	const [menuVisibility, setMenuVisibility] = useState(!!window.DISABLE_ANIMATION);

	const handleFocus = () => setMenuVisibility(true);
	const handlePointerEnter = () => setMenuVisibility(true);

	return (
		<SidebarItem
			{...props}
			is='div'
			interactive
			selected={selected}
			onFocus={handleFocus}
			onPointerEnter={handlePointerEnter}
			level={2}
			highlighted={unread}
		>
			<SidebarItemCol>
				<SidebarItemRow>
					{avatar && <SidebarItemAvatarWrapper>{avatar}</SidebarItemAvatarWrapper>}
					{icon}
					<SidebarItemTitle>
						<SidebarItemLink
							href={href}
							onClick={() => !selected && sidebar.toggle()}
							aria-label={title}
							aria-current={selected ? 'page' : undefined}
						>
							{title}
						</SidebarItemLink>
					</SidebarItemTitle>
					{time && <SidebarItemTimestamp>{formatDate(time)}</SidebarItemTimestamp>}
				</SidebarItemRow>
				<SidebarItemRow>
					<SidebarItemContent>{subtitle}</SidebarItemContent>
					{parentRoom}
					{titleIcon}
					{badges}
					{menu && (
						<SidebarItemMenu>{menuVisibility ? menu : <IconButton tabIndex={-1} aria-hidden size='mini' icon='kebab' />}</SidebarItemMenu>
					)}
				</SidebarItemRow>
			</SidebarItemCol>
		</SidebarItem>
	);
};

export default memo(SidePanelItem);
