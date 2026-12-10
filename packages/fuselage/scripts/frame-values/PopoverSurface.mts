import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { tileElevations, tileSurface } from './lib/tileFrames.mts';
import { space } from './lib/tokens.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

const generate = () => {
	// The surface of a flush tile, laid out as a column that scrolls what it holds. The block padding is the variant's
	// alone: a `padding` here would drop the `paddingBlock` of the variant
	const { padding: _padding, ...surface } = tileSurface;
	const frame = {
		...boxDefaults,
		render: 'div',
		...surface,
		paddingInline: 0,
		display: 'flex',
		flexDirection: 'column',
		overflow: 'auto',
	};

	return [
		constant('popoverSurfaceFrame', { ...textFrameDefaults(frame), ...frame }),
		constant('popoverSurfaceElevations', { '1': tileElevations['1'], '2': tileElevations['2'] }),
		constant('popoverSurfacePadding', { true: { paddingBlock: space('x12') }, false: { paddingBlock: 0 } }),
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/PopoverSurface/PopoverSurface.tsx'), generate }];

export default targets;
