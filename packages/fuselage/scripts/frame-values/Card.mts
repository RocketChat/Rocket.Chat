import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, offScale, percent, radius, space, themed } from './lib/tokens.mts';

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

// Every part may hold text, so each is a Text frame laid out as the plain element it replaces
const textFrame = (style: Record<string, Value>) => {
	const frame = { ...boxDefaults, ...style };
	return { ...textFrameDefaults(frame), ...frame };
};

// The spacing of a part's own children: the header, the title, the controls, the body, a row and a column
const spacing = space('x8');

// A row of the parts, its children centered on the line
const line = { display: 'flex', alignItems: 'center', gap: spacing };

const generateCard = () => {
	const frame = textFrame({
		display: 'flex',
		color: themed('font-default'),
		borderRadius: radius('large'),
		backgroundColor: themed('surface-light'),
	});

	const layouts = {
		vertical: { flexDirection: 'column', gap: space('x24') },
		// Wraps its content below the sm breakpoint and keeps it on one line from there
		horizontal: { flexWrap: { default: 'wrap', sm: 'nowrap' }, alignItems: 'center', gap: space('x16') },
	};

	// The hero's padding wins over the one of either layout
	const paddings = { vertical: { padding: space('x20') }, horizontal: { padding: space('x12') }, hero: { padding: offScale(28) } };

	const clickable = {
		cursor: { hover: 'pointer', focus: 'pointer' },
		outlineWidth: { hover: 0, focus: 0 },
		outlineStyle: { hover: 'none', focus: 'none' },
		backgroundColor: { default: themed('surface-light'), hover: themed('surface-hover'), focus: themed('surface-hover') },
	};

	return [
		constant('cardFrame', frame),
		constant('cardLayouts', layouts),
		constant('cardPaddings', paddings),
		constant('cardClickable', clickable),
	].join('\n\n');
};

const generateCardBody = () => {
	const frame = textFrame({ display: 'flex', flexGrow: 1, gap: spacing, ...fontScale('p2m') });

	return [
		constant('cardBodyFrame', frame),
		constant('cardBodyDirections', { row: { flexDirection: 'row' }, column: { flexDirection: 'column' } }),
		constant('cardBodyHeights', { full: { height: percent(100) } }),
	].join('\n\n');
};

const generateCardCol = () => {
	// The two gaps are stated apart, so the variant's row gap is not outranked by a gap shorthand in the zero build
	const frame = textFrame({ display: 'flex', flexDirection: 'column', rowGap: spacing, columnGap: spacing });

	// A column's rows sit closer in a horizontal card
	return [constant('cardColFrame', frame), constant('cardColInHorizontal', { rowGap: space('x4') })].join('\n\n');
};

const generateLine =
	(name: string, style: Record<string, Value> = {}) =>
	() =>
		constant(name, textFrame({ ...line, ...style }));

const generateCardTitle = () =>
	[
		constant('cardTitleFrame', textFrame(line)),
		constant('cardTitleScales', { h3: fontScale('h3'), h4: fontScale('h4'), h5: fontScale('h5') }),
	].join('\n\n');

const directory = join(import.meta.dirname, '../../src/components/Card');

const targets: Target[] = [
	{ file: join(directory, 'Card.tsx'), generate: generateCard },
	{ file: join(directory, 'CardBody.tsx'), generate: generateCardBody },
	{ file: join(directory, 'CardCol.tsx'), generate: generateCardCol },
	// The actions wrap onto more lines rather than overflow a narrow card
	{ file: join(directory, 'CardControls.tsx'), generate: generateLine('cardControlsFrame', { flexWrap: 'wrap' }) },
	{ file: join(directory, 'CardHeader.tsx'), generate: generateLine('cardHeaderFrame') },
	{ file: join(directory, 'CardRow.tsx'), generate: generateLine('cardRowFrame', { flexGrow: 1, flexShrink: 1 }) },
	{ file: join(directory, 'CardTitle.tsx'), generate: generateCardTitle },
];

export default targets;
