import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, radius, space, themed } from './lib/tokens.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

const generate = () => {
	const frame = {
		...boxDefaults,
		render: 'div',
		position: 'relative',
		display: 'inline-block',
		maxWidth: 240,
		paddingBlock: space('x8'),
		paddingInline: space('x12'),
		userSelect: 'none',
		wordBreak: 'break-word',
		pointerEvents: 'none',
		borderRadius: radius('medium'),
		...fontScale('p2m'),
	};

	return [
		constant('tooltipFrame', { ...textFrameDefaults(frame), ...frame }),
		constant('tooltipVariations', {
			dark: { color: themed('font-white'), backgroundColor: themed('surface-dark') },
			light: { color: themed('font-default'), backgroundColor: themed('surface-neutral') },
		}),
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/Tooltip/Tooltip.tsx'), generate }];

export default targets;
