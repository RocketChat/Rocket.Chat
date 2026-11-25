import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { GenericMenu, HeaderToolbarAction } from '@rocket.chat/ui-client';
import type { ComponentProps } from 'react';

type GenericMenuProps = ComponentProps<typeof GenericMenu>;

export type VideoCallMenuProps = Pick<GenericMenuProps, 'title' | 'className'> & {
	items: GenericMenuItemProps[];
	icon?: GenericMenuProps['icon'];
};

/** The room header's video call button, opening a menu of what the user can do with the room's calls. */
const VideoCallMenu = ({ items, title, className, icon = 'video' }: VideoCallMenuProps) => (
	<GenericMenu
		button={<HeaderToolbarAction icon={icon} />}
		title={title}
		icon={icon}
		className={className}
		items={items}
		placement='bottom-start'
	/>
);

export default VideoCallMenu;
