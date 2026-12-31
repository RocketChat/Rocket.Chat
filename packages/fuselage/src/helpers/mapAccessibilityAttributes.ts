import type { AriaAttributes } from 'react';

import type { ActionAccessibilityAttributes } from '../types/Attributes.contract';

export type WebStyleAccessibilityProps = ActionAccessibilityAttributes &
	Pick<AriaAttributes, 'aria-checked'> & {
		disabled?: boolean;
		testID?: string;
	};

const accessibilityKeys = [
	'role',
	'aria-label',
	'aria-labelledby',
	'aria-describedby',
	'aria-controls',
	'aria-current',
	'aria-disabled',
	'aria-expanded',
	'aria-haspopup',
	'aria-hidden',
	'aria-live',
	'aria-pressed',
	'aria-selected',
	'aria-checked',
	'testID',
] as const satisfies readonly (keyof WebStyleAccessibilityProps)[];

const accessibilityRoles: ReadonlySet<string> = new Set(['button', 'link', 'switch', 'checkbox', 'radio', 'tab', 'menuitem']);

/** An ARIA state as React Native reads it: the web also writes one as text. */
export const toBoolean = (value: boolean | 'true' | 'false' | undefined) =>
	value === undefined ? undefined : value === true || value === 'true';

const toChecked = (value: boolean | 'true' | 'false' | 'mixed' | undefined) => (value === 'mixed' ? 'mixed' : toBoolean(value));

/** The React Native accessibility props of a pressable part, from the web-style ones its props hold. */
export const mapAccessibilityAttributes = (props: WebStyleAccessibilityProps): Record<string, unknown> => {
	const mapped: Record<string, unknown> = {};
	// `props` may be the whole props object of the part, so only the accessibility keys and the test ID are forwarded
	for (const key of accessibilityKeys) {
		if (props[key] !== undefined) {
			mapped[key] = props[key];
		}
	}
	if (props['aria-hidden'] !== undefined) {
		mapped['aria-hidden'] = toBoolean(props['aria-hidden']);
	}
	if (props.role && accessibilityRoles.has(props.role)) {
		mapped.accessibilityRole = props.role;
	}

	const state = {
		disabled: props.disabled ?? toBoolean(props['aria-disabled']),
		checked: toChecked(props['aria-checked']) ?? toChecked(props['aria-pressed']),
		selected: toBoolean(props['aria-selected']),
		expanded: toBoolean(props['aria-expanded']),
	};
	const accessibilityState = Object.fromEntries(Object.entries(state).filter(([, value]) => value !== undefined));
	if (Object.keys(accessibilityState).length) {
		mapped.accessibilityState = accessibilityState;
	}

	return mapped;
};
