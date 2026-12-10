import { join } from 'node:path';

import { collapsed, fieldPaints, steady } from './InputBox.mts';
import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, offScale, radius, rem, size, space, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Select', file);

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

const text = (frame: Record<string, Value>) => ({ ...textFrameDefaults(frame), ...frame });

const generateBox = () => {
	const frame: Record<string, Value> = {
		render: 'div',
		position: 'relative',
		display: 'inline-flex',
		flexDirection: 'row',
		flexWrap: 'nowrap',
		alignItems: 'center',
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 'auto',
		borderWidth: 1,
		borderStyle: 'solid',
		borderRadius: radius('medium'),
		verticalAlign: 'baseline',
		wordBreak: 'break-all',
		color: themed('font-default'),
		outlineWidth: 0,
	};

	const regular = { minWidth: rem(144), minHeight: size('x40'), paddingBlock: space('x8'), paddingInline: offScale(15) };
	const small = { minWidth: rem(112), minHeight: size('x28'), paddingBlock: space('x4'), paddingInline: space('x8') };
	// The button of `Select` spreads its value and its chevron apart, in the body font whatever its size
	const trigger = { display: 'flex', justifyContent: 'space-between', ...fontScale('p2') };

	const layouts = {
		regular,
		'trigger': { ...regular, ...trigger },
		'trigger-small': { ...small, ...trigger },
	};

	const invalidText = {
		color: themed('font-titles-labels'),
		caretColor: { focus: themed('font-titles-labels'), press: themed('font-titles-labels') },
	};
	const disabled = { ...fieldPaints.disabled, pointerEvents: 'none' };
	// An open select keeps the focus look while the focus is in its list
	const expanded = { borderColor: themed('stroke-highlight'), backgroundColor: themed('surface-light') };

	// A select disabled by its own prop keeps its cursor; one whose element is disabled, by itself or by a fieldset, shows it.
	// Only an invalid select sets its text color: a valid one keeps the one of the page, or of a disabled button
	const paints = {
		'default': fieldPaints.default,
		'invalid': { ...fieldPaints.invalid, ...invalidText },
		'expanded': { ...expanded, boxShadow: steady(`0 0 0 2px ${themed('shadow-highlight')}`) },
		'expanded-invalid': {
			borderColor: themed('stroke-error'),
			backgroundColor: themed('surface-light'),
			boxShadow: steady(`0 0 0 2px ${themed('shadow-danger')}`),
			...invalidText,
		},
		disabled,
		'disabled-invalid': { ...disabled, color: themed('font-disabled') },
		'inert': { ...disabled, cursor: 'not-allowed' },
		'inert-invalid': { ...disabled, color: themed('font-disabled'), cursor: 'not-allowed' },
	};

	return [constant('selectBoxFrame', text(frame)), constant('selectBoxLayouts', layouts), constant('selectBoxPaints', paints)].join('\n');
};

const generateValue = () => {
	const frame: Record<string, Value> = webDefaults({ render: 'span', color: themed('font-default') });

	return [
		constant('selectValueFrame', text(frame)),
		constant('selectValueTones', { value: { color: themed('font-titles-labels') }, placeholder: { color: themed('font-hint') } }),
		constant('selectValueSmall', { true: fontScale('c1') }),
	].join('\n');
};

// The box `Position` places, which lets the pointer through while the list is closed
const generatePopup = () =>
	[constant('selectPopupFrame', webDefaults({ render: 'div' })), constant('selectPopupClosed', { true: { pointerEvents: 'none' } })].join(
		'\n',
	);

const generateAddon = () =>
	[
		constant(
			'selectAddonFrame',
			text(
				webDefaults({
					render: 'div',
					display: 'flex',
					flexDirection: 'row',
					flexWrap: 'nowrap',
					alignItems: 'flex-start',
					flexGrow: 0,
					flexShrink: 0,
					flexBasis: 'auto',
					color: themed('font-secondary-info'),
					marginInline: space('x4'),
					padding: 0,
					cursor: 'pointer',
					outlineWidth: 0,
				}),
			),
		),
		// Beside the filter of a select, it takes the color of the filter's text
		constant('selectAddonTones', {
			'field': { color: themed('font-titles-labels') },
			'field-disabled': { color: themed('font-disabled'), pointerEvents: 'none' },
		}),
	].join('\n');

const generateFocus = () => {
	const frame: Record<string, Value> = webDefaults({
		render: 'button',
		display: 'inline-block',
		userSelect: 'none',
		textAlign: 'start',
		verticalAlign: 'middle',
		whiteSpace: 'nowrap',
		textDecorationLine: 'none',
		backgroundColor: 'inherit',
		cursor: 'pointer',
		outlineWidth: 0,
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		color: themed('font-hint'),
		...fontScale('p2m'),
	});

	return [
		constant('selectFocusFrame', text(frame)),
		constant('selectFocusInert', { true: { cursor: 'not-allowed' } }),
		constant('selectFocusLast', { true: { order: 1 } }),
		constant('selectFocusCollapsed', { true: collapsed }),
	].join('\n');
};

const generateWrapper = () =>
	constant(
		'selectWrapperFrame',
		webDefaults({
			render: 'div',
			display: 'flex',
			alignItems: 'center',
			flexGrow: 1,
			flexShrink: 1,
			minWidth: 0,
			marginInline: offScale(-4),
			userSelect: 'none',
			whiteSpace: 'nowrap',
			opacity: 1,
		}),
	);

const generateItem = () => {
	const frame: Record<string, Value> = webDefaults({
		render: 'span',
		color: themed('font-default'),
		flexGrow: 1,
		marginInline: space('x4'),
		overflow: 'hidden',
		textOverflow: 'ellipsis',
	});

	return [
		constant('selectItemFrame', text(frame)),
		constant('selectItemTones', { value: { color: themed('font-titles-labels') }, placeholder: { color: themed('font-hint') } }),
		constant('selectItemEmphasis', { regular: fontScale('p2'), medium: fontScale('p2m') }),
	].join('\n');
};

// The values of a multiple select and its control, beside its addon
const generateField = () =>
	constant('selectFieldFrame', webDefaults({ render: 'div', display: 'flex', flexGrow: 1, marginInline: space('x4') }));

// Chips and the control, wrapping onto as many lines as they take
const generateValues = () =>
	[
		constant(
			'selectValuesFrame',
			webDefaults({ render: 'div', display: 'flex', flexWrap: 'wrap', alignItems: 'center', margin: offScale(-4) }),
		),
		constant('selectValuesGaps', { regular: { gap: space('x4') }, spacious: { gap: space('x8') } }),
	].join('\n');

export default [
	{ file: component('SelectBox.tsx'), generate: generateBox },
	{ file: component('SelectValue.tsx'), generate: generateValue },
	{ file: component('SelectPopup.tsx'), generate: generatePopup },
	{ file: component('SelectAddon.tsx'), generate: generateAddon },
	{ file: component('SelectFocus.tsx'), generate: generateFocus },
	{ file: component('SelectWrapper.tsx'), generate: generateWrapper },
	{ file: component('SelectItem.tsx'), generate: generateItem },
	{ file: component('SelectField.tsx'), generate: generateField },
	{ file: component('SelectValues.tsx'), generate: generateValues },
] satisfies Target[];
