import { join } from 'node:path';

import steps from '@rocket.chat/fuselage-tokens/dist/breakpoints.json';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { offScale, percent, space } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

type Breakpoint = keyof typeof steps;

const names = ['xs', 'sm', 'md', 'lg', 'xl'] as const satisfies Breakpoint[];

// The gutter of the breakpoints from md on is wider; a cell pads half of it on each side, and the grid takes as much
// back on its edges. Which one applies is read from the viewport's breakpoints at run time (see Deviations).
const half = (name: Breakpoint) => steps[name].gutterWidth / 2;

// As many digits as the stylesheet compiler kept, so the shares match the ones the stylesheet wrote
const share = (columns: number, total: number) => percent(Number(((columns / total) * 100).toFixed(10)));

const generateGrid = () => {
	const wrapper = webDefaults({ overflow: 'hidden' });

	const frame = webDefaults({ display: 'flex', flexDirection: 'row', flexWrap: 'wrap' });

	const gutters = {
		narrow: { margin: offScale(-half('xs')) },
		wide: { margin: offScale(-half('md')) },
		// A CardGrid spaces its cards by a gutter of its own
		card: { margin: offScale(-8) },
	};

	return [constant('gridWrapperFrame', wrapper), constant('gridFrame', frame), constant('gridGutters', gutters)].join('\n\n');
};

const generateGridItem = () => {
	const frame = webDefaults({ flexGrow: 1, flexShrink: 1, flexBasis: 0 });

	const gutters = {
		narrow: { padding: space('x8') },
		wide: { padding: space('x12') },
		card: { padding: space('x8') },
	};

	// The share of the row a cell spans, by breakpoint and number of that breakpoint's columns
	const spans = Object.fromEntries(
		names.flatMap((name) =>
			Array.from({ length: steps[name].columns }, (_, index) => {
				const value = share(index + 1, steps[name].columns);
				return [`${name}-${index + 1}`, { flexGrow: 0, flexBasis: value, maxWidth: value }] as const;
			}),
		),
	);

	// A CardGrid cell lays its card out as a single grid track, so the card fills the cell's height
	const card = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' };

	return [
		constant('gridItemFrame', frame),
		constant('gridItemGutters', gutters),
		constant('gridItemSpans', spans),
		constant('gridItemCard', card),
	].join('\n\n');
};

const directory = join(import.meta.dirname, '../../src/components/Grid');

const targets: Target[] = [
	{ file: join(directory, 'Grid.tsx'), generate: generateGrid },
	{ file: join(directory, 'GridItem.tsx'), generate: generateGridItem },
];

export default targets;
