import { join } from 'node:path';

import { constant } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, offScale, radius, rem, space, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/MessageReactions', file);

// The border a pill shows at rest, under the pointer and under the keyboard focus, which wins over the pointer
const border = (rest: string) => ({
	borderWidth: 1,
	borderStyle: 'solid',
	borderColor: { 'default': themed(rest), 'hover': themed('stroke-dark'), 'focus-visible': themed('stroke-highlight') },
});

const pill = webDefaults({
	render: 'div',
	display: 'inline-flex',
	alignItems: 'center',
	padding: offScale(2),
	cursor: 'pointer',
	color: themed('font-hint'),
	borderRadius: radius('medium'),
	backgroundColor: themed('surface-hover'),
	...border('stroke-light'),
	outlineWidth: { 'focus-visible': 0 },
	boxShadow: { 'focus-visible': `0 0 0 2px ${themed('stroke-extra-light-highlight')}` },
	...fontScale('c1'),
});

// Hover wins over a reaction of the user's own for the background
const mine = {
	color: themed('font-default'),
	backgroundColor: { default: themed('surface-selected'), hover: themed('surface-hover') },
	...border('stroke-dark'),
};

// Shown while the message is hovered or holds the keyboard focus, or the action itself does
const shown = (hidden: string | number, visible: string | number) => ({
	'default': hidden,
	'group-hover/item': visible,
	'group-focus-visible/item': visible,
	'focus-visible': visible,
});

const generateReactions = () =>
	constant(
		'messageReactionsFrame',
		webDefaults({ render: 'div', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space('x4') }),
	);

const generateAction = () =>
	constant('messageReactionActionFrame', { ...pill, opacity: shown(0, 1), pointerEvents: shown('none', 'auto') });

const generateCounter = () => {
	const frame = webDefaults({ render: 'div', color: themed('font-secondary-info'), marginInline: offScale(2) });
	return constant('messageReactionCounterFrame', { ...textFrameDefaults(frame), ...frame });
};

// A 14px square that a native glyph or a sprite fills; a glyph wider than the box stays centered over it
const generateEmoji = () => {
	const frame = {
		render: 'span',
		display: 'inline-flex',
		flexDirection: 'row',
		flexShrink: 1,
		minWidth: 'auto',
		minHeight: 'auto',
		justifyContent: 'center',
		overflow: 'visible',
		marginInline: offScale(2),
		verticalAlign: 'top',
		width: rem(14),
		height: rem(14),
		fontSize: rem(14),
		lineHeight: rem(14),
	};
	return constant('messageReactionEmojiFrame', { ...textFrameDefaults(frame), ...frame });
};

export default [
	{ file: component('MessageReactions.tsx'), generate: generateReactions },
	{
		file: component('MessageReaction.tsx'),
		generate: () => [constant('messageReactionFrame', pill), constant('messageReactionMine', mine)].join('\n\n'),
	},
	{ file: component('MessageReactionAction.tsx'), generate: generateAction },
	{ file: component('MessageReactionCounter.tsx'), generate: generateCounter },
	{ file: component('MessageReactionEmoji.tsx'), generate: generateEmoji },
] satisfies Target[];
