import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { radius, rem, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components', file);

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

const generateRoot = () => constant('optionsRootFrame', webDefaults({ render: 'div' }));

const generateList = () => {
	const frame = webDefaults({
		render: 'ol',
		margin: 0,
		padding: 0,
		borderRadius: radius('medium'),
		backgroundColor: themed('surface-light'),
	});

	// How tall the list grows before it scrolls
	const heights = {
		'x144': { maxHeight: rem(144) },
		'x200': { maxHeight: rem(200) },
		'x240': { maxHeight: rem(240) },
		'max-content': { maxHeight: 'max-content' },
	};

	return [constant('optionsListFrame', frame), constant('optionsListHeights', heights)].join('\n');
};

const generateListbox = () => constant('listboxFrame', webDefaults({ render: 'ul', margin: 0, padding: 0 }));

export default [
	{ file: component('Options/OptionsRoot.tsx'), generate: generateRoot },
	{ file: component('Options/OptionsList.tsx'), generate: generateList },
	{ file: component('Listbox/Listbox.tsx'), generate: generateListbox },
] satisfies Target[];
