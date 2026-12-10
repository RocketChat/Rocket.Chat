import { join } from 'node:path';

import { constant, textPart, truncated } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { fontScale, offScale, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/MessageSystem', file);

// The place of an `ItemContent`: the row keeps the avatar at the top when an attachment makes it tall, and a single line
// still centers on it
const generateContainer = () =>
	constant(
		'messageSystemContainerFrame',
		webDefaults({
			render: 'div',
			display: 'flex',
			flexDirection: 'column',
			flexGrow: 1,
			minWidth: 0,
			alignSelf: 'center',
			marginBlock: offScale(-4),
		}),
	);

export default [
	{ file: component('MessageSystemContainer.tsx'), generate: generateContainer },
	{
		file: component('MessageSystemBody.tsx'),
		generate: () => constant('messageSystemBodyFrame', textPart({ color: themed('font-default'), display: 'block', ...truncated })),
	},
	{
		file: component('MessageSystemName.tsx'),
		generate: () =>
			constant('messageSystemNameFrame', textPart({ flexShrink: 0, color: themed('font-titles-labels'), ...fontScale('p2b') })),
	},
] satisfies Target[];
