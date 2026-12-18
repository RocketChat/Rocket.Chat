import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { constant, textPart } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { borderWidth, fontScale, percent, radius, rem, space, themed } from './lib/tokens.mts';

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

// The wrapper draws the outer border and the corners, which a collapsed table ignores; the table hides the outer borders
// of its cells so the two don't double up
const generateTable = () =>
	[
		constant('markupTableWrapperFrame', {
			...boxDefaults,
			display: 'block',
			width: 'fit-content',
			maxWidth: percent(100),
			overflowX: 'auto',
		}),
		// The outline scrolls with the table: the side still to scroll to ends square, and the scroll bar sits below it
		constant('markupTableOutlineFrame', {
			...boxDefaults,
			display: 'block',
			width: 'max-content',
			overflow: 'hidden',
			borderWidth: borderWidth('default'),
			borderStyle: 'solid',
			borderColor: themed('stroke-light'),
			// Between the medium and large steps of the radius scale, as the mobile app rounds it
			borderRadius: rem(6),
		}),
		// The 16px the mobile app keeps between a table and the text around it
		// One variant: the compiler can't lower two that both set a margin
		constant('markupTableSpacing', {
			none: {},
			before: { marginBlockStart: space('x16') },
			after: { marginBlockEnd: space('x16') },
			both: { marginBlockStart: space('x16'), marginBlockEnd: space('x16') },
		}),
		// The columns keep the width of their content, so a table wider than the message scrolls instead of squeezing them
		constant(
			'markupTableFrame',
			textPart({ display: 'table', ...boxDefaults, width: 'max-content', borderCollapse: 'collapse', borderStyle: 'hidden' }),
		),
		constant('markupTableHeadFrame', { display: 'table-header-group', ...boxDefaults }),
		constant('markupTableBodyFrame', { display: 'table-row-group', ...boxDefaults }),
	].join('\n');

// Every other row of the body is tinted, starting with the second, as the mobile app paints them
const generateTableRow = () =>
	[
		constant('markupTableRowFrame', { display: 'table-row', ...boxDefaults, backgroundColor: themed('surface-light') }),
		constant('markupTableRowTinted', { true: { backgroundColor: themed('surface-tint') }, false: {} }),
	].join('\n');

const generateTableCell = () =>
	[
		constant(
			'markupTableCellFrame',
			textPart({
				display: 'table-cell',
				...boxDefaults,
				paddingBlock: space('x8'),
				paddingInline: space('x12'),
				borderWidth: borderWidth('default'),
				borderStyle: 'solid',
				borderColor: themed('stroke-light'),
				textAlign: 'start',
				verticalAlign: 'top',
				...fontScale('p2'),
				color: themed('font-default'),
			}),
		),
		constant('markupTableCellHeader', {
			true: { backgroundColor: themed('surface-neutral'), ...fontScale('p2b'), color: themed('font-titles-labels') },
			false: {},
		}),
		// A column is 60 to 324 pixels wide with its padding: its text wraps past 300, breaking a word longer than that
		constant(
			'markupTableCellContent',
			textPart({ display: 'block', ...boxDefaults, minWidth: rem(36), maxWidth: rem(300), wordWrap: 'break-word' }),
		),
		constant('markupTableCellAligns', { start: { textAlign: 'start' }, center: { textAlign: 'center' }, end: { textAlign: 'end' } }),
	].join('\n');

export default [
	{ file: component('MarkupList.tsx'), generate: generateList },
	{ file: component('MarkupListItem.tsx'), generate: generateListItem },
	{ file: component('MarkupQuote.tsx'), generate: generateQuote },
	{ file: component('MarkupHeading.tsx'), generate: generateHeading },
	{ file: component('MarkupTable.tsx'), generate: generateTable },
	{ file: component('MarkupTableRow.tsx'), generate: generateTableRow },
	{ file: component('MarkupTableCell.tsx'), generate: generateTableCell },
] satisfies Target[];
