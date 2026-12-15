import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { offScale, space } from './lib/tokens.mts';

const generate = () => {
	// A `span` lays out as a flex container too
	const frame = { ...boxDefaults, render: 'div', display: 'flex', flexDirection: 'column', flexWrap: 'nowrap', flexGrow: 0 };

	const gaps = {
		...Object.fromEntries((['x4', 'x8', 'x12', 'x16', 'x20', 'x24', 'x32', 'x40'] as const).map((step) => [step, { gap: space(step) }])),
		// The gaps callers set off the spacing scale
		x6: { gap: offScale(6) },
		x22: { gap: offScale(22) },
	};

	const aligns = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', baseline: 'baseline' };
	const justifies = { 'start': 'flex-start', 'center': 'center', 'end': 'flex-end', 'space-between': 'space-between' };

	// The look a list and a fieldset have of their own, which a stack drops
	const resets = {
		none: {},
		list: { margin: 0, padding: 0, listStyleType: 'none' },
		fieldset: { margin: 0, padding: 0, borderWidth: 0, borderStyle: 'none', minWidth: 0 },
	};

	// Direction, wrapping and growth all set flex properties, so they share one variant
	const flows = Object.fromEntries(
		(['column', 'row'] as const).flatMap((direction) =>
			[false, true].flatMap((wrap) =>
				[false, true].map((grow) => [
					`${direction}${wrap ? '-wrap' : ''}${grow ? '-grow' : ''}`,
					{
						...(direction === 'row' && { flexDirection: 'row' }),
						...(wrap && { flexWrap: 'wrap' }),
						...(grow && { flexGrow: 1 }),
					},
				]),
			),
		),
	);

	return [
		`const stackFrame = ${literal(frame)} as const;`,
		`const stackFlows = ${literal(flows)} as const;`,
		`const stackGaps = ${literal(gaps)} as const;`,
		`const stackAligns = ${literal(Object.fromEntries(Object.entries(aligns).map(([key, alignItems]) => [key, { alignItems }])))} as const;`,
		`const stackJustifies = ${literal(Object.fromEntries(Object.entries(justifies).map(([key, justifyContent]) => [key, { justifyContent }])))} as const;`,
		`const stackResets = ${literal(resets)} as const;`,
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/Stack/Stack.tsx'), generate }];

export default targets;
