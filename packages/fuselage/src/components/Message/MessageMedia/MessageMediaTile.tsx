import { styled, Text, View } from '@tamagui/core';
import { useContext, useEffect, useState } from 'react';

import { ariaAndDataAttributes } from '../../../helpers/ariaAndDataAttributes';
import { cx } from '../../../helpers/composeClassNames';
import { pickWebInteractionHandlers } from '../../../helpers/pickWebInteractionHandlers';
import { pickWebPressHandlers } from '../../../helpers/pickWebPressHandlers';
import type { WebPressableDivProps } from '../../../types/WebBoundProps';
import { PressTarget } from '../../PressTarget';
import type { MessageMediaTileContract } from './MessageMedia.contract';
import { MessageMediaTileContext } from './MessageMediaContext';

export type MessageMediaTileProps = WebPressableDivProps<MessageMediaTileContract> & { title?: string };

// handwritten draft frames, not yet produced by scripts/generate-frame-values.mts

const messageMediaTileFrame = {
	display: 'block',
	flexDirection: 'column',
	alignItems: 'normal',
	flexShrink: 1,
	minWidth: 0,
	minHeight: 0,
	render: 'div',
	position: 'relative',
	overflow: 'hidden',
	width: '100%',
	height: '100%',
	backgroundColor: '$rcx-surface-tint',
	borderRadius: '$radius.large',
	borderWidth: 1,
	borderStyle: 'solid',
	borderColor: '$rcx-stroke-extra-light',
	group: 'tile',
} as const;

const messageMediaTileImage = {
	display: 'block',
	render: 'img',
	width: '100%',
	height: '100%',
	objectFit: 'cover',
} as const;

const messageMediaTilePress = {
	display: 'block',
	render: 'div',
	position: 'absolute',
	top: 0,
	right: 0,
	bottom: 0,
	left: 0,
	cursor: 'pointer',
	borderRadius: '$radius.large',
	// a transparent outline is what forced-colors mode paints, since it drops the box-shadow ring
	outlineWidth: { 'focus-visible': 2 },
	outlineStyle: { 'default': 'none', 'focus-visible': 'solid' },
	outlineColor: { 'focus-visible': 'transparent' },
	outlineOffset: { 'focus-visible': -2 },
	// the same ring as an Item, drawn inside because the tile clips what spills past its edge
	boxShadow: {
		'focus-visible': 'inset 0 0 0 2px $rcx-stroke-highlight',
	},
} as const;

const messageMediaTileOverflow = {
	display: 'flex',
	flexDirection: 'row',
	alignItems: 'center',
	justifyContent: 'center',
	render: 'div',
	position: 'absolute',
	top: 0,
	right: 0,
	bottom: 0,
	left: 0,
	pointerEvents: 'none',
	backgroundColor: '$rcx-surface-overlay',
	color: '$rcx-font-pure-white',
	fontSize: '1.5rem',
	lineHeight: '2rem',
	fontWeight: '600',
	letterSpacing: 0,
} as const;

// anchors a MessageToolbar x4 inside the tile's top end
const messageMediaTileToolbarSlot = {
	display: 'block',
	render: 'div',
	position: 'absolute',
	top: 28,
	insetInlineEnd: '$space.x4',
	width: 0,
	height: 0,
	opacity: {
		'default': 0,
		'group-hover/tile': 1,
		'group-focus-within/tile': 1,
	},
	pointerEvents: {
		'default': 'none',
		'group-hover/tile': 'auto',
		'group-focus-within/tile': 'auto',
	},
} as const;

const TileFrame = styled(View, {
	...messageMediaTileFrame,
	variants: {
		span: {
			none: {},
			rows: { gridRow: '1 / -1' },
			two: { gridRow: 'span 2' },
		},
	},
});
const ImageFrame = styled(View, { ...messageMediaTileImage });
const PressFrame = styled(View, { ...messageMediaTilePress });
const OverflowFrame = styled(Text, { ...messageMediaTileOverflow });
const ToolbarSlotFrame = styled(View, { ...messageMediaTileToolbarSlot });

/**
 * One image of an album, which opens the image when pressed and can float a toolbar over its corner.
 */
const MessageMediaTile = (props: MessageMediaTileProps) => {
	const { role = 'button', src, alt, toolbar } = props;
	const slot = useContext(MessageMediaTileContext);
	const [hovered, setHovered] = useState(false);
	const outOfTabOrder = props.tabIndex === -1;
	const tabIndex = outOfTabOrder ? -1 : (slot?.tabIndex ?? props.tabIndex ?? 0);
	const span = slot?.span ?? props.span ?? 'none';
	const overflowCount = (props.overflowCount ?? 0) + (slot?.hidden ?? 0);
	const overflowName = slot?.hidden && slot.overflowLabel ? slot.overflowLabel(alt, overflowCount) : undefined;
	// a tile out of the tab order keeps its toolbar out too, except under the pointer
	const toolbarInert = tabIndex === -1 && !hovered;
	const pressable = Boolean(props.onPress || props.onClick);
	const repair = slot?.repair;

	useEffect(() => {
		repair?.();
		return repair;
	}, [repair, outOfTabOrder]);

	return (
		<TileFrame
			span={span}
			className={cx('rcx-message-media__tile', props.className)}
			render={<div onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)} onFocus={slot?.activate} />}
		>
			{src && <ImageFrame render={<img src={src} alt='' aria-hidden='true' draggable={false} />} />}
			{overflowCount > 0 && <OverflowFrame>{`+${overflowCount}`}</OverflowFrame>}
			<PressTarget press={{ ...props, role }}>
				<PressFrame
					className='rcx-message-media__tile-press'
					render={
						<div
							{...ariaAndDataAttributes(props)}
							{...pickWebInteractionHandlers(props)}
							{...pickWebPressHandlers(props)}
							// a div with the button role gets no Enter or Space activation from the browser
							onKeyDown={(event) => {
								props.onKeyDown?.(event);
								if (
									pressable &&
									!event.defaultPrevented &&
									event.target === event.currentTarget &&
									(event.key === 'Enter' || event.key === ' ')
								) {
									event.preventDefault();
									event.currentTarget.click();
								}
							}}
							aria-label={props['aria-label'] ?? overflowName ?? (alt || undefined)}
							data-mosaic-index={slot?.index}
							data-mosaic-skip={outOfTabOrder || undefined}
							ref={props.ref}
							id={props.id}
							title={props.title}
							role={role}
							tabIndex={tabIndex}
						/>
					}
				/>
			</PressTarget>
			{toolbar && <ToolbarSlotFrame render={<div inert={toolbarInert} />}>{toolbar}</ToolbarSlotFrame>}
		</TileFrame>
	);
};

export default MessageMediaTile;
