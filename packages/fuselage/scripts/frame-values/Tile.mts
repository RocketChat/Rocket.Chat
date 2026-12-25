import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { tileElevations, tileSurface } from './lib/tileFrames.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

const generate = () => {
	const frame = { ...boxDefaults, render: 'div', ...tileSurface };

	return [
		constant('tileFrame', { ...textFrameDefaults(frame), ...frame }),
		constant('tileElevations', tileElevations),
		constant('tileFlush', { true: { padding: 0 }, false: {} }),
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/Tile/Tile.tsx'), generate }];

export default targets;
