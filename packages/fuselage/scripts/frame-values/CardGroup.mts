import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { offScale, space } from './lib/tokens.mts';

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

// The group may hold text beside its cards, so it is a Text frame laid out as the plain element it replaces
const textFrame = (style: Record<string, Value>) => {
	const frame = { ...boxDefaults, ...style };
	return { ...textFrameDefaults(frame), ...frame };
};

const generate = () => {
	const frame = textFrame({
		display: 'flex',
		flexDirection: 'row',
		flexWrap: 'nowrap',
		justifyContent: 'flex-start',
		alignItems: 'center',
	});

	const aligns = {
		start: { justifyContent: 'flex-start' },
		center: { justifyContent: 'center' },
		end: { justifyContent: 'flex-end' },
	};

	// The group spaces its cards, so a card carries no margin of its own
	const spacings = {
		// 16px between the cards, none before the first or after the last
		'row': { columnGap: space('x16') },
		// 8px between the cards
		'column': { flexDirection: 'column', rowGap: space('x8') },
		// 16px both ways, and the outer edges of each line 8px inside the group
		'wrap': { flexWrap: 'wrap', rowGap: space('x16'), columnGap: space('x16'), paddingInline: space('x8') },
		// A stacked group that wraps keeps its spacing, and pulls what follows it 16px closer
		'column-wrap': { flexDirection: 'column', flexWrap: 'wrap', rowGap: space('x8'), marginBlockEnd: offScale(-16) },
	};

	return [
		constant('cardGroupFrame', frame),
		constant('cardGroupAligns', aligns),
		constant('cardGroupStretch', { alignItems: 'stretch' }),
		constant('cardGroupSpacings', spacings),
	].join('\n\n');
};

const directory = join(import.meta.dirname, '../../src/components/CardGroup');

const targets: Target[] = [{ file: join(directory, 'CardGroup.tsx'), generate }];

export default targets;
