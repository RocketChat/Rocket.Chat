import { styled, Text } from '@tamagui/core';

import { ariaAndDataAttributes } from '../../../helpers/ariaAndDataAttributes';
import { cx } from '../../../helpers/composeClassNames';
import { pickWebContainerHandlers } from '../../../helpers/pickWebContainerHandlers';
import type { WebDivProps } from '../../../types/WebBoundProps';
import { Icon } from '../../Icon';
import type { MessageMediaMetaContract } from './MessageMedia.contract';

export type MessageMediaMetaProps = WebDivProps<MessageMediaMetaContract>;

// handwritten draft frame, not yet produced by scripts/generate-frame-values.mts

const messageMediaMetaFrame = {
	display: 'flex',
	flexDirection: 'row',
	alignItems: 'center',
	flexWrap: 'wrap',
	flexShrink: 1,
	minWidth: 'auto',
	minHeight: 'auto',
	render: 'div',
	gap: '$space.x4',
	marginBlockEnd: '$space.x8',
	color: '$rcx-font-secondary-info',
	fontSize: '0.75rem',
	lineHeight: '1rem',
	fontWeight: '400',
	letterSpacing: 0,
} as const;

const MetaFrame = styled(Text, { ...messageMediaMetaFrame });

/**
 * The summary line under an album: what it holds, and an action over all of it.
 */
const MessageMediaMeta = (props: MessageMediaMetaProps) => (
	<MetaFrame
		className={cx('rcx-message-media__meta', props.className)}
		render={
			<div
				{...ariaAndDataAttributes(props)}
				{...pickWebContainerHandlers(props)}
				ref={props.ref}
				id={props.id}
				title={props.title}
				role={props.role}
				tabIndex={props.tabIndex}
			/>
		}
	>
		{props.icon && <Icon name={props.icon} size='x16' />}
		{props.children}
		{props.action && (
			<>
				<span aria-hidden='true'>·</span>
				{props.action}
			</>
		)}
	</MetaFrame>
);

export default MessageMediaMeta;
