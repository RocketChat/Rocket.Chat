import { styled, View } from '@tamagui/core';
import { Children, cloneElement, Fragment, isValidElement, type ReactNode } from 'react';

import { ariaAndDataAttributes } from '../../../helpers/ariaAndDataAttributes';
import { cx } from '../../../helpers/composeClassNames';
import { pickWebContainerHandlers } from '../../../helpers/pickWebContainerHandlers';
import type { WebDivProps } from '../../../types/WebBoundProps';
import type { MessageFileListContract } from './MessageMedia.contract';
import { MessageFileListItemContext } from './MessageMediaContext';

export type MessageFileListProps = WebDivProps<MessageFileListContract>;

// handwritten draft frame, not yet produced by scripts/generate-frame-values.mts

const messageFileListFrame = {
	display: 'flex',
	flexDirection: 'column',
	alignItems: 'stretch',
	flexShrink: 1,
	minWidth: 0,
	minHeight: 'auto',
	render: 'div',
	width: '100%',
	maxWidth: 480,
	marginBlock: '$space.x4',
	overflow: 'hidden',
	backgroundColor: '$rcx-surface-light',
	borderRadius: '$radius.medium',
	borderWidth: 1,
	borderStyle: 'solid',
	borderColor: '$rcx-stroke-extra-light',
} as const;

const ListFrame = styled(View, { ...messageFileListFrame });

// a fragment of rows counts as its rows, each keyed under the fragment so siblings never share a key
const flatten = (children: ReactNode, prefix = ''): ReactNode[] =>
	Children.toArray(children).flatMap((child) => {
		if (!isValidElement<{ children?: ReactNode }>(child)) {
			return [child];
		}
		if (child.type === Fragment) {
			return flatten(child.props.children, `${prefix}${child.key}/`);
		}
		return prefix ? [cloneElement(child, { key: `${prefix}${child.key}` })] : [child];
	});

/**
 * A group of documents shown together in one card.
 */
const MessageFileList = (props: MessageFileListProps) => {
	const items = flatten(props.children);

	return (
		<ListFrame
			className={cx('rcx-message-media__file-list', props.className)}
			render={
				<div
					{...ariaAndDataAttributes(props)}
					{...pickWebContainerHandlers(props)}
					ref={props.ref}
					id={props.id}
					title={props.title}
					role={props.role ?? 'list'}
					tabIndex={props.tabIndex}
				/>
			}
		>
			{items.map((item, index) => (
				<MessageFileListItemContext.Provider
					key={isValidElement(item) && item.key !== null ? item.key : index}
					value={{ divided: index < items.length - 1 }}
				>
					{item}
				</MessageFileListItemContext.Provider>
			))}
		</ListFrame>
	);
};

export default MessageFileList;
