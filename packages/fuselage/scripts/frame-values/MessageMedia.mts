import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import type { Value } from './lib/literal.mts';
import { constant } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { borderWidth, fontScale, fraction, offScale, percent, radius, rem, size, space, themed } from './lib/tokens.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/MessageMedia', file);

const fill = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 };

const hairline = { borderWidth: borderWidth('default'), borderStyle: 'solid', borderColor: themed('stroke-extra-light') };

const generateTile = () =>
	[
		constant('messageMediaTileFrame', {
			display: 'block',
			flexDirection: 'column',
			alignItems: 'normal',
			flexShrink: 1,
			minWidth: 0,
			minHeight: 0,
			render: 'div',
			position: 'relative',
			width: percent(100),
			height: percent(100),
			backgroundColor: themed('surface-tint'),
			borderRadius: radius('large'),
			...hairline,
			group: 'tile',
		}),
		// The image and its overlay round their own corners, so the tile doesn't clip a toolbar wider than itself
		constant('messageMediaTileImage', {
			display: 'block',
			render: 'img',
			width: percent(100),
			height: percent(100),
			objectFit: 'cover',
			borderRadius: radius('large'),
		}),
		constant('messageMediaTilePress', {
			display: 'block',
			render: 'button',
			...fill,
			margin: 0,
			padding: 0,
			borderWidth: 0,
			backgroundColor: 'transparent',
			cursor: 'pointer',
			borderRadius: radius('large'),
			// A transparent outline is what forced-colors mode paints, since it drops the box-shadow ring
			outlineWidth: { 'focus-visible': offScale(2) },
			outlineStyle: { 'default': 'none', 'focus-visible': 'solid' },
			outlineColor: { 'focus-visible': 'transparent' },
			outlineOffset: { 'focus-visible': -2 },
			// The same ring as an Item, drawn inside so it doesn't cover the next tile
			boxShadow: { 'focus-visible': `inset 0 0 0 2px ${themed('stroke-highlight')}` },
		}),
		// Names the image of a tile that does nothing when pressed
		constant('messageMediaTileReadOnly', { display: 'block', render: 'div', ...fill }),
		constant('messageMediaTileOverflow', {
			display: 'flex',
			flexDirection: 'row',
			alignItems: 'center',
			justifyContent: 'center',
			render: 'div',
			...fill,
			borderRadius: radius('large'),
			pointerEvents: 'none',
			backgroundColor: themed('surface-overlay'),
			color: themed('font-pure-white'),
			// The count is larger than any step of the type scale that has this weight
			fontSize: rem(24),
			lineHeight: rem(32),
			fontWeight: '600',
			letterSpacing: 0,
		}),
		// Anchors a MessageToolbar x4 inside the tile's top end
		constant('messageMediaTileToolbarSlot', {
			display: 'block',
			render: 'div',
			position: 'absolute',
			top: offScale(28),
			insetInlineEnd: space('x4'),
			width: 0,
			height: 0,
			opacity: { 'default': 0, 'group-hover/tile': 1, 'group-focus-within/tile': 1 },
			pointerEvents: { 'default': 'none', 'group-hover/tile': 'auto', 'group-focus-within/tile': 'auto' },
		}),
	].join('\n\n');

const columns = (...shares: number[]) => shares.map(fraction).join(' ');

const generateMosaic = () => {
	const desktop = { width: offScale(480), height: offScale(264), maxWidth: percent(100) };
	const compact = { width: percent(100), maxWidth: offScale(320), gridAutoRows: offScale(96) };

	// One grid per variant and tile count
	const layouts: Record<string, Record<string, Value>> = {
		'desktop-1': { ...desktop, gridTemplateColumns: columns(1), gridTemplateRows: columns(1) },
		'desktop-2': { ...desktop, gridTemplateColumns: columns(1, 1), gridTemplateRows: columns(1) },
		'desktop-3': { ...desktop, gridTemplateColumns: columns(2, 1), gridTemplateRows: columns(1, 1) },
		'desktop-4': { ...desktop, gridTemplateColumns: columns(2, 1), gridTemplateRows: columns(1, 1, 1) },
		'desktop-5': { ...desktop, gridTemplateColumns: columns(2, 1, 1), gridTemplateRows: columns(1, 1) },
		'compact-1': { ...compact, gridTemplateColumns: columns(1) },
		'compact-2': { ...compact, gridTemplateColumns: columns(1, 1) },
		'compact-many': { ...compact, gridTemplateColumns: columns(1, 1) },
	};

	return [
		constant('messageMediaMosaicFrame', {
			...boxDefaults,
			display: 'grid',
			minWidth: 0,
			render: 'div',
			gap: space('x4'),
			marginBlock: space('x4'),
		}),
		constant('mosaicLayouts', layouts),
	].join('\n\n');
};

const generateMeta = () =>
	constant('messageMediaMetaFrame', {
		...boxDefaults,
		display: 'flex',
		alignItems: 'center',
		flexWrap: 'wrap',
		render: 'div',
		gap: space('x4'),
		marginBlockEnd: space('x8'),
		color: themed('font-secondary-info'),
		...fontScale('c1'),
	});

const generateFileList = () =>
	constant('messageFileListFrame', {
		display: 'flex',
		flexDirection: 'column',
		alignItems: 'stretch',
		flexShrink: 1,
		minWidth: 0,
		minHeight: 'auto',
		render: 'div',
		width: percent(100),
		maxWidth: offScale(480),
		marginBlock: space('x4'),
		overflow: 'hidden',
		backgroundColor: themed('surface-light'),
		borderRadius: radius('medium'),
		...hairline,
	});

const generateFileListItem = () =>
	[
		constant('messageFileListItemChip', {
			display: 'flex',
			flexDirection: 'row',
			alignItems: 'center',
			justifyContent: 'center',
			flexShrink: 0,
			render: 'div',
			width: size('x32'),
			height: size('x32'),
			borderRadius: radius('medium'),
		}),
		constant(
			'chipLooks',
			Object.fromEntries(
				(['danger', 'success', 'info'] as const).map((look) => [
					look,
					{ backgroundColor: themed(`status-background-${look}`), color: themed(`status-font-on-${look}`) },
				]),
			),
		),
	].join('\n\n');

export default [
	{ file: component('MessageMediaTile.tsx'), generate: generateTile },
	{ file: component('MessageMediaMosaic.tsx'), generate: generateMosaic },
	{ file: component('MessageMediaMeta.tsx'), generate: generateMeta },
	{ file: component('MessageFileList.tsx'), generate: generateFileList },
	{ file: component('MessageFileListItem.tsx'), generate: generateFileListItem },
] satisfies Target[];
