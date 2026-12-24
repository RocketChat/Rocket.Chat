import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, offScale, radius, rem, size, space, themed } from './lib/tokens.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/InputBox', file);

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

const text = (frame: Record<string, Value>) => ({ ...textFrameDefaults(frame), ...frame });

// A value that is the same in every state, still keyed by focus-within: Tamagui's runtime remounts an element whose frame
// starts or stops tracking it, and a field would lose its value and its focus
export const steady = (value: Value) => ({ 'default': value, 'focus-within': value });

// The border and fill of a field, in each of its states: an invalid field keeps the error stroke while it is hovered,
// focused or pressed, and a disabled one, invalid or not, has the muted fill
export const fieldPaints = {
	default: {
		borderColor: {
			'default': themed('stroke-light'),
			'hover': themed('stroke-dark'),
			'focus-within': themed('stroke-highlight'),
			'focus': themed('stroke-highlight'),
			'press': themed('stroke-dark'),
		},
		backgroundColor: themed('surface-light'),
		boxShadow: {
			'default': 'none',
			'focus-within': `0 0 0 2px ${themed('shadow-highlight')}`,
			'focus': `0 0 0 2px ${themed('shadow-highlight')}`,
			'press': 'none',
		},
	},
	invalid: {
		borderColor: themed('stroke-error'),
		backgroundColor: themed('surface-light'),
		boxShadow: {
			'default': 'none',
			'focus-within': `0 0 0 2px ${themed('shadow-danger')}`,
			'focus': `0 0 0 2px ${themed('shadow-danger')}`,
			'press': 'none',
		},
	},
	disabled: {
		borderColor: themed('stroke-light'),
		backgroundColor: themed('surface-disabled'),
		boxShadow: steady('none'),
	},
} satisfies Record<string, Record<string, Value>>;

// What gives way to the value shown in its place: it takes no room, and leaves at once
export const collapsed = { width: 0, opacity: 0, transitionProperty: 'none' };

const generateInput = () => {
	const frame: Record<string, Value> = {
		render: 'input',
		position: 'relative',
		display: 'inline-flex',
		flexDirection: 'row',
		flexGrow: 1,
		flexShrink: 0,
		flexBasis: 'auto',
		width: 0,
		alignItems: 'unset',
		minHeight: 'auto',
		margin: 0,
		padding: 0,
		borderWidth: 0,
		borderStyle: 'solid',
		verticalAlign: 'baseline',
		whiteSpace: 'nowrap',
		wordBreak: 'break-all',
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		outlineWidth: 0,
		backgroundColor: 'transparent',
		caretColor: { focus: themed('font-titles-labels'), press: themed('font-titles-labels') },
	};

	// A field on its own is outlined, which its paint draws; one inside an input box wrapper leaves the outline to the wrapper
	const boxes = {
		'regular': {
			minWidth: rem(128),
			minHeight: size('x40'),
			paddingBlock: space('x8'),
			paddingInline: offScale(15),
			...fontScale('p2m'),
		},
		'small': {
			minWidth: rem(112),
			minHeight: size('x28'),
			paddingBlock: space('x4'),
			paddingInline: space('x8'),
			...fontScale('c1'),
		},
		'bare': { minWidth: rem(128), ...fontScale('p2m') },
		'bare-small': { minWidth: rem(128), ...fontScale('c1') },
		'inset': { minWidth: 0, ...fontScale('p2m') },
		'inset-small': { minWidth: 0, ...fontScale('c1') },
		// The filter of a select, a row item beside its value and its addon
		'filter': {
			display: 'inline-block',
			flexShrink: 1,
			minWidth: 'auto',
			marginInline: space('x4'),
			userSelect: 'none',
			textAlign: 'start',
			...fontScale('p2m'),
		},
	};

	const notAllowed = { cursor: 'not-allowed' };

	const paints = {
		...Object.fromEntries(
			Object.entries(fieldPaints).map(([state, paint]) => [
				`outlined|${state}`,
				{ borderWidth: 1, borderRadius: radius('medium'), ...paint, ...(state === 'disabled' && notAllowed) },
			]),
		),
		'bare|default': {},
		'bare|invalid': {},
		'bare|disabled': notAllowed,
		// The filter of a select takes the fill of the select around it, and opens its list
		'filter|default': { backgroundColor: 'inherit', cursor: 'pointer' },
		'filter|invalid': { backgroundColor: 'inherit', cursor: 'pointer' },
		'filter|disabled': { backgroundColor: 'inherit', ...notAllowed },
	};

	const tones = {
		text: { color: themed('font-titles-labels') },
		placeholder: { color: themed('font-hint') },
		disabled: { color: themed('font-disabled') },
	};

	const controls = {
		'textarea': {
			overflow: 'auto',
			resize: 'none',
			wordWrap: 'break-word',
			wordBreak: 'normal',
			verticalAlign: 'middle',
			whiteSpace: 'normal',
		},
		'select': { overflow: 'auto', appearance: 'none' },
		'select-multiple': { overflow: 'auto', appearance: 'none', verticalAlign: 'middle' },
		'filter': { appearance: 'none', verticalAlign: 'middle' },
	};

	return [
		constant('inputFrame', text(frame)),
		constant('inputBoxes', boxes),
		constant('inputPaints', paints),
		constant('inputTones', tones),
		constant('inputControls', controls),
		constant('inputInvisible', { true: { visibility: 'hidden', opacity: 0 }, collapsed }),
		// Puts the field after the chips beside it
		constant('inputLast', { true: { order: 1 } }),
	].join('\n');
};

const generateWrapper = () => {
	const frame: Record<string, Value> = {
		render: 'label',
		position: 'relative',
		display: 'flex',
		flexDirection: 'row',
		flexWrap: 'nowrap',
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 'auto',
		margin: 0,
		borderWidth: 1,
		borderStyle: 'solid',
		borderRadius: radius('medium'),
		verticalAlign: 'baseline',
		wordBreak: 'break-all',
		outlineWidth: 0,
		cursor: 'default',
		color: themed('font-default'),
		...fontScale('p2m'),
	};

	// A small box keeps its own padding even when the end addon is flush
	const layouts = {
		'regular': { alignItems: 'center', minWidth: rem(144), minHeight: size('x40'), paddingBlock: space('x8'), paddingInline: offScale(15) },
		'flush': {
			alignItems: 'center',
			minWidth: rem(144),
			minHeight: size('x40'),
			paddingBlock: space('x4'),
			paddingInlineStart: offScale(15),
			paddingInlineEnd: space('x4'),
		},
		'textarea': {
			alignItems: 'flex-start',
			minWidth: rem(144),
			minHeight: size('x40'),
			paddingBlock: space('x8'),
			paddingInline: offScale(15),
		},
		'textarea-flush': {
			alignItems: 'flex-start',
			minWidth: rem(144),
			minHeight: size('x40'),
			paddingBlock: space('x4'),
			paddingInlineStart: offScale(15),
			paddingInlineEnd: space('x4'),
		},
		'small': {
			alignItems: 'center',
			minWidth: rem(112),
			minHeight: size('x28'),
			maxHeight: size('x28'),
			paddingBlock: space('x4'),
			paddingInline: space('x8'),
		},
	};

	const paints = {
		default: fieldPaints.default,
		invalid: fieldPaints.invalid,
		disabled: { ...fieldPaints.disabled, cursor: 'not-allowed', pointerEvents: 'none' },
	};

	return [
		constant('inputBoxWrapperFrame', text(frame)),
		constant('inputBoxWrapperLayouts', layouts),
		constant('inputBoxWrapperPaints', paints),
		constant('inputBoxWrapperInvisible', { true: { visibility: 'hidden', opacity: 0 } }),
	].join('\n');
};

const generateAddon = () => {
	const frame: Record<string, Value> = {
		render: 'span',
		display: 'flex',
		flexDirection: 'row',
		flexWrap: 'nowrap',
		alignItems: 'flex-start',
		flexGrow: 0,
		flexShrink: 0,
		flexBasis: 'auto',
		minWidth: 'auto',
		minHeight: 'auto',
		cursor: 'pointer',
		outlineWidth: 0,
		color: themed('font-titles-labels'),
	};

	return [
		constant('inputBoxAddonFrame', text(frame)),
		constant('inputBoxAddonSides', { start: { marginInlineEnd: space('x8') }, end: { marginInlineStart: space('x8') } }),
		constant('inputBoxAddonMuted', { true: { color: themed('font-disabled'), pointerEvents: 'none' } }),
	].join('\n');
};

const generateSkeleton = () => {
	const frame: Record<string, Value> = {
		render: 'div',
		display: 'inline-flex',
		flexDirection: 'row',
		alignItems: 'unset',
		flexGrow: 1,
		flexShrink: 0,
		flexBasis: 0,
		minWidth: rem(128),
		minHeight: size('x40'),
		paddingBlock: offScale(11),
		paddingInline: offScale(15),
		verticalAlign: 'baseline',
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		color: themed('font-titles-labels'),
		borderWidth: 1,
		borderStyle: 'solid',
		borderColor: themed('stroke-light'),
		borderRadius: radius('medium'),
		backgroundColor: themed('surface-light'),
		...fontScale('p2m'),
	};

	return constant('inputBoxSkeletonFrame', text(frame));
};

export default [
	{ file: component('InputField.tsx'), generate: generateInput },
	{ file: component('InputBoxWrapper.tsx'), generate: generateWrapper },
	{ file: component('InputBoxAddon.tsx'), generate: generateAddon },
	{ file: component('InputBoxSkeleton.tsx'), generate: generateSkeleton },
] satisfies Target[];
