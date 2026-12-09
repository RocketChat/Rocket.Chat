import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { radius, themed } from './lib/tokens.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

// The background of each tone of the group: the opaque action covers it and the ghost segment shows it through. The
// translucency lives in the color, as an `opacity` would fade the children
const translucent = (kind: string) => ({
	backgroundColor: `color-mix(in srgb, ${themed(`button-background-${kind}-default` as Parameters<typeof themed>[0])} 70%, transparent)`,
});

const generate = () =>
	[
		constant('splitButtonFrame', {
			...boxDefaults,
			render: 'div',
			display: 'inline-flex',
			flexWrap: 'nowrap',
			alignItems: 'stretch',
			borderRadius: radius('medium'),
		}),
		constant('splitButtonTones', {
			default: translucent('secondary'),
			danger: translucent('danger'),
			warning: translucent('warning'),
			success: translucent('success'),
			primary: translucent('primary'),
		}),
	].join('\n\n');

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/SplitButton/SplitButton.tsx'), generate }];

export default targets;
