import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, percent, rem, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Menu', file);

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

const generatePopup = () =>
	[
		constant('menuPopupFrame', webDefaults({ render: 'div' })),
		// How wide the popup grows before its items truncate
		constant('menuPopupCaps', { x250: { maxWidth: rem(250) }, full: { maxWidth: percent(100) } }),
	].join('\n');

// Where the popups of the submenus mount: it lays out as if its children were the popup's own
const generateMount = () =>
	constant('menuPortalMountFrame', { ...webDefaults({ render: 'span' }), display: 'contents', boxSizing: 'content-box' });

const generateDescription = () => {
	// A plain flex item of the row, on a line of its own
	const frame: Record<string, Value> = webDefaults({
		render: 'div',
		flexBasis: percent(100),
		whiteSpace: 'normal',
		wordBreak: 'break-word',
		color: themed('font-secondary-info'),
		...fontScale('p2'),
	});
	return constant('menuItemDescriptionFrame', { ...textFrameDefaults(frame), ...frame });
};

export default [
	{ file: component('MenuPopup.tsx'), generate: generatePopup },
	{ file: component('MenuPortalMount.tsx'), generate: generateMount },
	{ file: component('MenuItemDescription.tsx'), generate: generateDescription },
] satisfies Target[];
