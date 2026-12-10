import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, percent, space, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/ThreadMessage', file);

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

const textFrame = (style: Record<string, Value>) => {
	const frame = webDefaults(style);
	return { ...textFrameDefaults(frame), ...frame };
};

const truncated = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

// The preview's column: the place of an `ItemContent`, in small text of the info color
const generateThreadMessage = () =>
	constant(
		'threadContentFrame',
		webDefaults({
			render: 'div',
			display: 'flex',
			flexDirection: 'column',
			flexGrow: 1,
			minWidth: 0,
			gap: space('x8'),
			...truncated,
			color: themed('font-info'),
			...fontScale('c1'),
		}),
	);

// The gap of a message row, so the preview text starts on the message text column
const generateRow = () =>
	constant('threadRowFrame', webDefaults({ render: 'div', display: 'flex', alignItems: 'center', minWidth: 0, gap: space('x8') }));

// It can hold bare text, so it is a text part laid out as a row
const generateContainer = () =>
	constant(
		'threadContainerFrame',
		textFrame({ render: 'div', color: themed('font-default'), display: 'flex', width: percent(100), minWidth: 0, ...truncated }),
	);

const generateBody = () => constant('threadBodyFrame', textFrame({ render: 'div', ...truncated, color: themed('font-default') }));

const generateOrigin = () =>
	[
		constant('threadOriginFrame', textFrame({ render: 'div', ...truncated })),
		constant('threadOriginSystem', { color: themed('font-default') }),
	].join('\n');

export default [
	{ file: component('ThreadMessage.tsx'), generate: generateThreadMessage },
	{ file: component('ThreadMessageRow.tsx'), generate: generateRow },
	{ file: component('ThreadMessageContainer.tsx'), generate: generateContainer },
	{ file: component('ThreadMessageBody.tsx'), generate: generateBody },
	{ file: component('ThreadMessageOrigin.tsx'), generate: generateOrigin },
] satisfies Target[];
