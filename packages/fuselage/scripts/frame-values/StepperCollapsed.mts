import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { fraction, space } from './lib/tokens.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

// The button and the expanded part share one grid cell, so the control grows from the button's width to the stepper's
const cell = { gridArea: '1 / 1' };

const generateStepperCollapsed = () =>
	[
		constant('stepperCollapsedFrame', {
			...boxDefaults,
			render: 'div',
			display: 'inline-grid',
			alignItems: 'center',
			// Each part keeps its own width at the start of the cell: the folded stepper takes no room
			justifyItems: 'start',
		}),
		constant('stepperCollapsedTriggerFrame', { ...boxDefaults, render: 'div', display: 'flex', ...cell }),
		constant('stepperCollapsedTriggerExpanded', { true: { opacity: 0 }, false: { opacity: 1 } }),
		constant('stepperCollapsedContentFrame', { ...boxDefaults, render: 'div', display: 'grid', ...cell }),
		// The column of the controls opens from nothing to their width
		constant('stepperCollapsedContentExpanded', {
			true: { opacity: 1, gridTemplateColumns: fraction(1) },
			false: { opacity: 0, gridTemplateColumns: fraction(0) },
		}),
		constant('stepperCollapsedControlsFrame', {
			...boxDefaults,
			render: 'div',
			display: 'flex',
			alignItems: 'center',
			gap: space('x8'),
			// Lets the column close below the controls' width
			minWidth: 0,
		}),
	].join('\n\n');

const targets: Target[] = [
	{ file: join(import.meta.dirname, '../../src/components/StepperCollapsed/StepperCollapsed.tsx'), generate: generateStepperCollapsed },
];

export default targets;
