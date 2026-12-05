import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { space } from './lib/tokens.mts';

const gaps = { small: 'x4', medium: 'x8', large: 'x16' } as const;

const generateButtonGroup = () =>
	Object.entries(gaps)
		.map(([name, step]) => `const ${name}Gap = ${literal({ gap: space(step) })} as const;`)
		.join('\n\n');

const targets: Target[] = [
	{ file: join(import.meta.dirname, '../../src/components/ButtonGroup/ButtonGroup.tsx'), generate: generateButtonGroup },
];

export default targets;
