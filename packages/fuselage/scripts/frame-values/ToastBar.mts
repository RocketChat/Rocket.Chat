import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { radius, size, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/ToastBar', file);

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

// Along the bottom edge of the toast, outside the flow
const generateProgress = () =>
	constant(
		'progressFrame',
		webDefaults({
			render: 'div',
			position: 'absolute',
			bottom: 0,
			insetInline: 0,
			overflow: 'hidden',
			height: size('x4'),
			borderBottomLeftRadius: radius('medium'),
			borderBottomRightRadius: radius('medium'),
		}),
	);

const generateIcon = () =>
	constant('toastBarIconVariants', {
		// The info icon takes the color of the row
		info: {},
		success: { color: themed('status-font-on-success') },
		error: { color: themed('status-font-on-danger') },
	});

export default [
	{ file: component('ToastBarProgress.tsx'), generate: generateProgress },
	{ file: component('ToastBarIcon.tsx'), generate: generateIcon },
] satisfies Target[];
