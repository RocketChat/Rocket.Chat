import { join } from 'node:path';

import { constant } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { offScale, radius, space, themed, zIndex } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/MessageToolbar', file);

// Overlaid above the message's top edge, without changing the layout around it
const generateToolbar = () =>
	constant(
		'messageToolbarFrame',
		webDefaults({
			render: 'div',
			position: 'absolute',
			zIndex: zIndex('sticky'),
			top: offScale(-24),
			insetInlineEnd: 0,
			padding: offScale(2),
			borderWidth: 1,
			borderStyle: 'solid',
			borderColor: themed('stroke-extra-light'),
			borderRadius: radius('medium'),
			backgroundColor: themed('surface-room'),
		}),
	);

// Anchored where the toolbar sits, not on the message's edge, so it still intersects the viewport when that edge is
// fractional
const generateWrapper = () =>
	[
		constant(
			'messageToolbarWrapperFrame',
			webDefaults({ render: 'div', position: 'absolute', top: 0, insetInlineEnd: space('x20'), display: 'none', userSelect: 'none' }),
		),
		constant('messageToolbarWrapperVisible', { display: 'inline-block' }),
	].join('\n\n');

export default [
	{ file: component('MessageToolbar.tsx'), generate: generateToolbar },
	{ file: component('MessageToolbarWrapper.tsx'), generate: generateWrapper },
] satisfies Target[];
