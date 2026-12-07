import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, radius, rem, size, space, themed } from './lib/tokens.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

const generateStepper = () =>
	constant('stepperFrame', {
		...boxDefaults,
		render: 'div',
		display: 'inline-flex',
		flexWrap: 'nowrap',
		alignItems: 'stretch',
		borderRadius: radius('medium'),
		backgroundColor: themed('button-background-secondary-translucent'),
	});

const generateStepperValue = () => {
	const frame = {
		render: 'output',
		// A block, not a flex container, so the text it holds can end in an ellipsis
		display: 'block',
		alignContent: 'center',
		flexShrink: 1,
		boxSizing: 'border-box',
		paddingInline: space('x8'),
		width: size('x64'),
		overflow: 'hidden',
		textAlign: 'center',
		whiteSpace: 'nowrap',
		// A Text frame breaks words by default in the zero build and not in the runtime one
		wordWrap: 'normal',
		textOverflow: 'ellipsis',
		color: themed('font-default'),
		fontVariantNumeric: 'tabular-nums',
	};

	return [
		constant('stepperValueFrame', { ...textFrameDefaults(frame), ...frame }),
		constant('stepperValueSpans', { narrow: {}, wide: { width: rem(128) } }),
		constant('stepperValueScales', { small: fontScale('c1'), medium: fontScale('c1'), large: fontScale('p2') }),
	].join('\n\n');
};

const directory = join(import.meta.dirname, '../../src/components/Stepper');

const targets: Target[] = [
	{ file: join(directory, 'Stepper.tsx'), generate: generateStepper },
	{ file: join(directory, 'StepperValue.tsx'), generate: generateStepperValue },
];

export default targets;
