import { SidebarItem, SidebarItemAvatarWrapper, SidebarItemTitle } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

import { useSearchOptionProps } from './hooks/useSearchActiveOption';

export type NavBarSearchItemProps = {
	title: string;
	avatar: ReactNode;
	icon: ReactNode;
	actions?: ReactNode;
	href?: string;
	unread?: boolean;
	selected?: boolean;
	badges?: ReactNode;
	clickable?: boolean;
} & Omit<ComponentProps<typeof SidebarItem>, 'title' | 'children' | 'highlighted'>;

const NavBarSearchItem = ({ icon, title, avatar, actions, unread, badges, ...props }: NavBarSearchItemProps) => {
	const optionProps = useSearchOptionProps(props.id);

	return (
		<SidebarItem role='option' {...props} {...optionProps} highlighted={unread}>
			{avatar && <SidebarItemAvatarWrapper>{avatar}</SidebarItemAvatarWrapper>}
			{icon && icon}
			<SidebarItemTitle>{title}</SidebarItemTitle>
			{badges && badges}
			{actions && actions}
		</SidebarItem>
	);
};

export default NavBarSearchItem;
