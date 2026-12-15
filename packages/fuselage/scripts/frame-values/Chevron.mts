import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';

const generate = () => {
	const frame = { ...boxDefaults, render: 'span', display: 'inline-flex', alignSelf: 'center' };

	// Left and right mirror with the direction of the text, which the stylesheet follows
	const directions = {
		down: { transform: 'rotate(0deg)' },
		up: { transform: 'rotate(-180deg)' },
		right: {},
		left: {},
		none: {},
	};

	const aligns = { center: {}, start: { alignSelf: 'flex-start' }, middle: { verticalAlign: 'middle' } };

	return [
		`const chevronFrame = ${literal(frame)} as const;`,
		`const chevronDirections = ${literal(directions)} as const;`,
		`const chevronAligns = ${literal(aligns)} as const;`,
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/Chevron/Chevron.tsx'), generate }];

export default targets;
