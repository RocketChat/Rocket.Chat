import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { space } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

// A Text frame, since the content is whatever the consumer puts in it, text included
const textBlock = (style: Record<string, Parameters<typeof literal>[0]>) => {
	const frame = webDefaults(style);
	return { ...textFrameDefaults(frame), ...frame };
};

const directory = join(import.meta.dirname, '../../src/components/Dropdown');

const targets: Target[] = [
	// The element the content of a popover sits in, which lays it out as a plain block
	{ file: join(directory, 'DropdownDesktop.tsx'), generate: () => constant('dropdownContentFrame', textBlock({ render: 'div' })) },
	// The content of a bottom sheet, padded on the block axis instead of the sheet itself
	{
		file: join(directory, 'DropdownMobile.tsx'),
		generate: () => constant('dropdownSheetContentFrame', textBlock({ render: 'div', paddingBlock: space('x16') })),
	},
];

export default targets;
