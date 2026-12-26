import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { disabledPaint, kindColors, paintStyle } from './lib/buttonFrames.mts';
import { iconFrames } from './lib/iconFrames.mts';
import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { fontScale, offScale, radius, rem, size, space, themed } from './lib/tokens.mts';

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

// The round end of a part, on the physical corners the stylesheet squared: a group's halves meet without one
const rounded = radius('extra-large');
const corners = (left: boolean, right: boolean) => ({
	borderTopLeftRadius: left ? rounded : 0,
	borderBottomLeftRadius: left ? rounded : 0,
	borderTopRightRadius: right ? rounded : 0,
	borderBottomRightRadius: right ? rounded : 0,
});

const generate = () => {
	const frame = {
		...boxDefaults,
		render: 'div',
		display: 'flex',
		alignItems: 'center',
		overflow: 'hidden',
		outlineStyle: 'none',
		fontVariantNumeric: 'tabular-nums',
	};

	// What the label part and the dismiss button share, whether a button or a static item
	const part = {
		...boxDefaults,
		display: 'flex',
		justifyContent: 'center',
		alignItems: 'center',
		margin: 0,
		paddingBlock: 0,
		paddingInlineStart: space('x8'),
		columnGap: space('x4'),
		overflow: 'hidden',
		whiteSpace: 'nowrap',
		textOverflow: 'ellipsis',
		outlineStyle: 'none',
	};

	const button = {
		...part,
		render: 'button',
		cursor: 'pointer',
		borderWidth: offScale(1),
		borderStyle: 'solid',
	};

	const item = { ...part, render: 'span', borderWidth: 0, borderStyle: 'none' };

	const paints = Object.fromEntries(
		(['primary', 'secondary'] as const).flatMap((kind) => [
			[kind, paintStyle(kindColors(kind))],
			[`${kind}-disabled`, disabledPaint(kindColors(kind))],
		]),
	);

	// A static bubble takes the resting colors of the button of its kind
	const itemPaints = Object.fromEntries(
		(['primary', 'secondary'] as const).map((kind) => [
			kind,
			{ color: themed(`button-font-on-${kind}`), backgroundColor: themed(`button-background-${kind}-default`) },
		]),
	);

	const label = {
		render: 'span',
		// A block, not a flex container, so the text it holds can end in an ellipsis
		display: 'block',
		flexShrink: 1,
		minWidth: 'auto',
		minHeight: 'auto',
		overflow: 'hidden',
		whiteSpace: 'nowrap',
		// A Text frame breaks words by default in the zero build and not in the runtime one
		wordWrap: 'normal',
		textOverflow: 'ellipsis',
		fontFamily: 'inherit',
		// The zero build sizes a Text frame by its border box and the runtime one by its content box
		boxSizing: 'content-box',
	};

	// The content of a pressed button sits 1px lower
	const nudge = { transform: { 'default': 'none', 'group-press/bubble': 'translateY(1px)' } };

	const sizes = constant('bubbleSizes', { regular: { height: size('x28') }, small: { height: size('x20') } });
	// A leading icon asks for more room at the end, unless the dismiss button sits there
	const trails = constant('bubbleTrails', { regular: { paddingInlineEnd: space('x8') }, wide: { paddingInlineEnd: space('x12') } });
	const cornerSet = constant('bubbleCorners', { alone: corners(true, true), first: corners(true, false), last: corners(false, true) });

	return {
		root: () => constant('bubbleFrame', frame),
		button: () => [constant('bubbleButton', button), constant('bubblePaints', paints), sizes, trails, cornerSet].join('\n\n'),
		item: () => [constant('bubbleItem', item), constant('bubbleItemPaints', itemPaints), sizes, trails, cornerSet].join('\n\n'),
		content: () =>
			[
				iconFrames('bubbleGlyph', ['Glyph']),
				constant('bubbleGlyphFrame', { fontSize: rem(16) }),
				// In a button the glyph moves with the press; in a static bubble it keeps its distance from the label
				constant('bubbleGlyphPlaces', { button: nudge, item: { marginInlineEnd: space('x8') } }),
				constant('bubbleLabel', label),
				constant('bubbleLabelPlaces', { button: nudge, item: {} }),
				constant('bubbleLabelSizes', { regular: fontScale('c2'), small: fontScale('micro') }),
			].join('\n\n'),
	};
};

const frames = generate();
const directory = join(import.meta.dirname, '../../src/components/Bubble');

export default [
	{ file: join(directory, 'Bubble.tsx'), generate: frames.root },
	{ file: join(directory, 'BubbleButton.tsx'), generate: frames.button },
	{ file: join(directory, 'BubbleItem.tsx'), generate: frames.item },
	{ file: join(directory, 'BubbleContent.tsx'), generate: frames.content },
] satisfies Target[];
