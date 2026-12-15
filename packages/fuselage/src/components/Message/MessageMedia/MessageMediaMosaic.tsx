import { styled, View } from '@tamagui/core';
import { Children, cloneElement, Fragment, isValidElement, type ReactNode } from 'react';

import { ariaAndDataAttributes } from '../../../helpers/ariaAndDataAttributes';
import { cx } from '../../../helpers/composeClassNames';
import { mergeRefs } from '../../../helpers/mergeRefs';
import { pickWebContainerHandlers } from '../../../helpers/pickWebContainerHandlers';
import type { WebDivProps } from '../../../types/WebBoundProps';
import type { MessageMediaMosaicContract } from './MessageMedia.contract';
import MessageMediaMosaicCell from './MessageMediaMosaicCell';
import { cellKey, useMosaicRovingFocus } from './useMosaicRovingFocus';

export type MessageMediaMosaicProps = WebDivProps<MessageMediaMosaicContract>;

// handwritten draft frame, not yet produced by scripts/generate-frame-values.mts

const messageMediaMosaicFrame = {
	display: 'grid',
	flexDirection: 'row',
	alignItems: 'normal',
	flexShrink: 1,
	minWidth: 0,
	minHeight: 'auto',
	render: 'div',
	gap: '$space.x4',
	marginBlock: '$space.x4',
} as const;

const messageMediaMosaicDesktop = {
	width: 480,
	height: 264,
	maxWidth: '100%',
} as const;

const messageMediaMosaicCompact = {
	width: '100%',
	maxWidth: 320,
	gridAutoRows: 96,
} as const;

// one grid per variant and tile count
const mosaicLayouts = {
	'desktop-1': { ...messageMediaMosaicDesktop, gridTemplateColumns: '1fr', gridTemplateRows: '1fr' },
	'desktop-2': { ...messageMediaMosaicDesktop, gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr' },
	'desktop-3': { ...messageMediaMosaicDesktop, gridTemplateColumns: '2fr 1fr', gridTemplateRows: '1fr 1fr' },
	'desktop-4': { ...messageMediaMosaicDesktop, gridTemplateColumns: '2fr 1fr', gridTemplateRows: '1fr 1fr 1fr' },
	'desktop-5': { ...messageMediaMosaicDesktop, gridTemplateColumns: '2fr 1fr 1fr', gridTemplateRows: '1fr 1fr' },
	'compact-1': { ...messageMediaMosaicCompact, gridTemplateColumns: '1fr' },
	'compact-2': { ...messageMediaMosaicCompact, gridTemplateColumns: '1fr 1fr' },
	'compact-many': { ...messageMediaMosaicCompact, gridTemplateColumns: '1fr 1fr' },
} as const;

type MosaicLayout = keyof typeof mosaicLayouts;

const DESKTOP_MAX_TILES = 5;

const layoutFor = (variant: 'desktop' | 'compact', count: number): MosaicLayout => {
	if (variant === 'desktop') {
		return `desktop-${Math.max(1, Math.min(count, DESKTOP_MAX_TILES))}` as MosaicLayout;
	}
	if (count <= 2) {
		return count === 2 ? 'compact-2' : 'compact-1';
	}
	return 'compact-many';
};

const MosaicFrame = styled(View, {
	...messageMediaMosaicFrame,
	variants: {
		layout: mosaicLayouts,
	},
});

type TileSpan = 'none' | 'rows' | 'two';

// a lone or paired compact image is as tall as the large tile of a fuller album, so every tile takes two rows
const spanFor = (variant: 'desktop' | 'compact', count: number, index: number): TileSpan => {
	if (variant === 'compact' && count <= 2) {
		return 'two';
	}
	if (index !== 0 || count < 3) {
		return 'none';
	}
	return variant === 'desktop' ? 'rows' : 'two';
};

// a fragment of tiles counts as its tiles, each keyed under the fragment so siblings never share a key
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
 * The grid of an album: the first tile is the large one beside the rest. The desktop grid shows at most five tiles and
 * counts the others on the last one shown. The album is one tab stop; the horizontal arrows, Home and End move between
 * its tiles.
 */
const MessageMediaMosaic = (props: MessageMediaMosaicProps) => {
	const { variant = 'desktop', overflowLabel } = props;
	const all = flatten(props.children);
	const cells = variant === 'desktop' ? all.slice(0, DESKTOP_MAX_TILES) : all;
	const hidden = all.length - cells.length;
	const count = cells.length;
	const { frameRef, activeIndex, activate, repair, handleKeyDown } = useMosaicRovingFocus(cells, props.children, props.onKeyDown);

	return (
		<MosaicFrame
			layout={layoutFor(variant, count)}
			className={cx('rcx-message-media__mosaic', `rcx-message-media__mosaic--${variant}`, props.className)}
			render={
				<div
					{...ariaAndDataAttributes(props)}
					{...pickWebContainerHandlers(props)}
					onKeyDown={handleKeyDown}
					ref={mergeRefs(props.ref, frameRef)}
					id={props.id}
					title={props.title}
					role={props.role ?? 'group'}
					tabIndex={props.tabIndex}
				/>
			}
		>
			{cells.map((cell, index) => (
				<MessageMediaMosaicCell
					key={cellKey(cell, index)}
					index={index}
					active={index === activeIndex}
					span={spanFor(variant, count, index)}
					hidden={index === count - 1 ? hidden : 0}
					overflowLabel={index === count - 1 && hidden > 0 ? overflowLabel : undefined}
					activate={activate}
					repair={repair}
				>
					{cell}
				</MessageMediaMosaicCell>
			))}
		</MosaicFrame>
	);
};

export default MessageMediaMosaic;
