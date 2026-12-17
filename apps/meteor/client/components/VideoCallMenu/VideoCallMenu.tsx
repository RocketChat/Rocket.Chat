import { SplitButton, SplitButtonTrigger } from '@rocket.chat/fuselage';
import type { Keys as IconName } from '@rocket.chat/icons';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { GenericMenu, HeaderToolbarAction } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

export type VideoCallMenuProps = {
	title: string;
	items: GenericMenuItemProps[];
	className?: string;
	icon?: IconName;
	/** Starts a call from the button itself, with the menu on a trigger of its own; without it the button only opens the menu. */
	onStart?: () => void;
};

/** The room header's video call button: it starts a call, next to a menu of what the user can do with the room's calls. */
const VideoCallMenu = ({ items, title, className, icon = 'video', onStart }: VideoCallMenuProps) => {
	const { t } = useTranslation();

	if (!onStart) {
		return (
			<GenericMenu
				button={<HeaderToolbarAction icon={icon} />}
				title={title}
				icon={icon}
				className={className}
				items={items}
				placement='bottom-start'
			/>
		);
	}

	return (
		<SplitButton aria-label={title} className={className}>
			<HeaderToolbarAction icon={icon} aria-label={title} title={title} onClick={onStart} />
			<GenericMenu
				button={<SplitButtonTrigger size='small' icon='chevron-down' />}
				title={t('Video_call_options')}
				icon='chevron-down'
				items={items}
				placement='bottom-end'
			/>
		</SplitButton>
	);
};

export default VideoCallMenu;
