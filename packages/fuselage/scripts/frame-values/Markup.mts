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
			paddingBlockStart: space('x4'),
			paddingBlockEnd: 0,
			paddingInlineStart: 0,
			paddingInlineEnd: 0,
			listStyle: 'none',
		}),
		// A nested list sits in its item, indented by what the item's own indent used to be
		constant('markupListNested', { true: { paddingBlockStart: 0, paddingInlineStart: rem(20) }, false: {} }),
	].join('\n');

const generateListItem = () =>
	[
		constant('markupListItemFrame', { ...element, display: 'list-item', padding: 0 }),
		constant(
			'markupListItemMarker',
			textPart({ display: 'inline', paddingInline: space('x8'), fontWeight: '700', userSelect: 'none' }),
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
