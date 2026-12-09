import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { space, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/AutoComplete', file);

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

// The field and the chips of the selected options, wrapping onto as many lines as they take
const generateGroup = () =>
	constant(
		'autoCompleteGroupFrame',
		webDefaults({ render: 'div', display: 'flex', flexGrow: 1, alignItems: 'center', flexWrap: 'wrap', gap: space('x4') }),
	);

const generateAddon = () => {
	const frame: Record<string, Value> = webDefaults({ render: 'div', color: themed('font-titles-labels') });
	return constant('autoCompleteAddonFrame', { ...textFrameDefaults(frame), ...frame });
};

export default [
	{ file: component('AutoCompleteGroup.tsx'), generate: generateGroup },
	{ file: component('AutoCompleteAddon.tsx'), generate: generateAddon },
] satisfies Target[];
