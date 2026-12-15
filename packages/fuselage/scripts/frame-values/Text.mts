import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, themed } from './lib/tokens.mts';

const fontScales = ['hero', 'h1', 'h2', 'h3', 'h4', 'h5', 'p1', 'p1m', 'p1b', 'p2', 'p2m', 'p2b', 'c1', 'c2', 'micro'] as const;

const fontColors = [
	'white',
	'disabled',
	'annotation',
	'hint',
	'secondary-info',
	'default',
	'titles-labels',
	'info',
	'danger',
	'pure-black',
	'pure-white',
] as const;

const statusColors = ['info', 'success', 'warning', 'warning-2', 'danger', 'service-1', 'service-2'] as const;

const generate = () => {
	// The element keeps the display its tag has: a heading is a block, a `span` is inline, a list item is a list item
	const frame = {
		render: 'div',
		display: 'block',
		flexDirection: 'row',
		alignItems: 'normal',
		flexGrow: 0,
		flexShrink: 1,
		flexBasis: 'auto',
		minWidth: 'auto',
		minHeight: 'auto',
		boxSizing: 'border-box',
		margin: 0,
		padding: 0,
		fontVariantNumeric: 'tabular-nums',
	};

	// A legend keeps the display the reset gives it
	const displays = { 'block': {}, 'inline': { display: 'inline' }, 'list-item': { display: 'list-item' }, 'table': { display: 'table' } };

	const scales = Object.fromEntries(fontScales.map((name) => [name, fontScale(name)]));

	// `status-font-on-primary` names no color of the palette, so it leaves the color it inherits, as on develop
	const colors = {
		...Object.fromEntries(fontColors.map((name) => [name, { color: themed(`font-${name}`) }])),
		...Object.fromEntries(statusColors.map((name) => [`status-font-on-${name}`, { color: themed(`status-font-on-${name}`) }])),
		'status-font-on-primary': {},
	};

	// Truncation and word breaking both set overflow properties, so they share one variant
	const truncated = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
	// `word-wrap` is the name `overflow-wrap` has in the frame's defaults; one key keeps the variant above the default
	const brokenWords = { wordWrap: 'anywhere' };
	const wrappings = { 'normal': {}, 'truncate': truncated, 'break': brokenWords, 'truncate-break': { ...truncated, ...brokenWords } };

	return [
		`const textFrame = ${literal({ ...textFrameDefaults(frame), ...frame })} as const;`,
		`const textDisplays = ${literal(displays)} as const;`,
		`const textFontScales = ${literal(scales)} as const;`,
		`const textColors = ${literal(colors)} as const;`,
		`const textWrappings = ${literal(wrappings)} as const;`,
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/Text/Text.tsx'), generate }];

export default targets;
