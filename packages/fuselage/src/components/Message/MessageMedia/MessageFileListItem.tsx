import { styled, View } from '@tamagui/core';
import { useContext } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { Icon } from '../../Icon';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '../../Item';
import type { MessageFileListItemContract } from './MessageMedia.contract';
import { MessageFileListItemContext } from './MessageMediaContext';

export type MessageFileListItemProps = MessageFileListItemContract & {
	className?: string;
	id?: string;
};

// handwritten draft frame, not yet produced by scripts/generate-frame-values.mts

const messageFileListItemChip = {
	display: 'flex',
	flexDirection: 'row',
	alignItems: 'center',
	justifyContent: 'center',
	flexShrink: 0,
	render: 'div',
	width: 32,
	height: 32,
	borderRadius: '$radius.medium',
} as const;

const chipLooks = {
	danger: {
		backgroundColor: '$rcx-status-background-danger',
		color: '$rcx-status-font-on-danger',
	},
	success: {
		backgroundColor: '$rcx-status-background-success',
		color: '$rcx-status-font-on-success',
	},
	info: {
		backgroundColor: '$rcx-status-background-info',
		color: '$rcx-status-font-on-info',
	},
} as const;

const ChipFrame = styled(View, {
	...messageFileListItemChip,
	variants: { look: chipLooks },
});

/**
 * One document of a file list: a typed icon, its name and details, and the actions that apply to it.
 */
const MessageFileListItem = (props: MessageFileListItemProps) => {
	const { icon, iconBackground = 'info', title, subtitle, actions } = props;
	const listSlot = useContext(MessageFileListItemContext);

	return (
		<Item
			className={cx('rcx-message-media__file-list-item', props.className)}
			id={props.id}
			role={props.role ?? 'listitem'}
			inset='md'
			insetBlock='sm'
			divided={props.divided ?? listSlot?.divided}
		>
			<ItemMedia>
				<ChipFrame look={iconBackground}>
					<Icon name={icon} size='x20' />
				</ChipFrame>
			</ItemMedia>
			<ItemContent>
				<ItemTitle>{title}</ItemTitle>
				{subtitle && <ItemDescription>{subtitle}</ItemDescription>}
			</ItemContent>
			{actions && <ItemActions>{actions}</ItemActions>}
		</Item>
	);
};

export default MessageFileListItem;
