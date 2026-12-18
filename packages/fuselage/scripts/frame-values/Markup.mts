import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { constant, textPart } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { borderWidth, fontScale, radius, rem, space, themed } from './lib/tokens.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Markup', file);

// The elements keep the display their tag has, and the margin the app's reset gives them: none. Padding is each frame's, in the properties it varies
const element = textPart({ display: 'block', ...boxDefaults, flexGrow: 0, flexBasis: 'auto', margin: 0 });

const generateList = () =>
	[
		// The font is the surrounding text's; the markers are real children of the items
		constant('markupListFrame', {
			...element,
			// The items space themselves from what is above them
			paddingBlockStart: 0,
			paddingBlockEnd: 0,
			paddingInlineStart: 0,
			paddingInlineEnd: 0,
			listStyle: 'none',
		}),
		// A nested list sits in its item's text, which the item already indents past its marker
		constant('markupListNested', { true: { paddingInlineStart: 0 }, false: {} }),
		constant('markupListUnderTask', { true: { paddingInlineStart: rem(24) }, false: {} }),
	].join('\n');

const generateListItem = () =>
	[
		// Half a line between items, and every line of a marked item indented past its marker
		constant('markupListItemFrame', { ...element, display: 'list-item', padding: 0, paddingBlockStart: space('x8') }),
		constant('markupListItemMarked', { true: { paddingInlineStart: rem(24) }, false: {} }),
		// The marker hangs in the item's indent, so the wrapped lines of the item line up with its text
		constant(
			'markupListItemMarker',
			textPart({
				display: 'inline-block',
				minWidth: rem(24),
				marginInlineStart: rem(-24),
				paddingInlineEnd: space('x4'),
				textAlign: 'end',
				fontWeight: '700',
				userSelect: 'none',
			}),
		),
	].join('\n');

const generateQuote = () =>
	constant('markupQuoteFrame', {
		...element,
		paddingBlock: 0,
		paddingInline: space('x8'),
		borderWidth: borderWidth('default'),
		borderStyle: 'solid',
		borderRadius: radius('small'),
		backgroundColor: { default: themed('surface-tint'), hover: themed('surface-hover') },
		borderBlockColor: { default: themed('stroke-extra-light'), hover: themed('stroke-light') },
		borderInlineEndColor: { default: themed('stroke-extra-light'), hover: themed('stroke-light') },
		borderInlineStartColor: themed('stroke-medium'),
	});

const generateHeading = () =>
	[
		constant('markupHeadingFrame', { ...element, padding: 0 }),
		constant(
			'markupHeadingLevels',
			Object.fromEntries((['h1', 'h2', 'h3', 'h4'] as const).map((level, index) => [index + 1, fontScale(level)])),
		),
	].join('\n');

export default [
	{ file: component('MarkupList.tsx'), generate: generateList },
	{ file: component('MarkupListItem.tsx'), generate: generateListItem },
	{ file: component('MarkupQuote.tsx'), generate: generateQuote },
	{ file: component('MarkupHeading.tsx'), generate: generateHeading },
] satisfies Target[];
