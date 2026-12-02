import { join } from 'node:path';

import { iconFrames } from './lib/iconFrames.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { radius, space, themed } from './lib/tokens.mts';
import { framedIconKinds } from '../../src/components/FramedIcon/FramedIcon.contract.ts';

const generate = () => {
	const frame = {
		padding: space('x4'),
		borderRadius: radius('medium'),
		backgroundColor: themed('surface-tint'),
	};

	const tones = {
		neutral: { color: themed('font-secondary-info') },
		...Object.fromEntries(framedIconKinds.map((kind) => [kind, { color: themed(`status-font-on-${kind}`) }])),
	};

	return [
		iconFrames('framedIcon', ['Glyph', 'Sizes']),
		`const framedIconFrame = ${literal(frame)} as const;`,
		`const framedIconTones = ${literal(tones)} as const;`,
	].join('\n\n');
};

export default [{ file: join(import.meta.dirname, '../../src/components/FramedIcon/FramedIcon.web.tsx'), generate }] satisfies Target[];
