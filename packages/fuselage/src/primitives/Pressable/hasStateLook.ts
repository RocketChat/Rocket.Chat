import { isValidElement } from 'react';
import type { ReactElement } from 'react';

const states = new Set(['hover', 'press', 'active', 'focus', 'focus-visible', 'focus-within']);

const namesState = (style: unknown): boolean =>
	typeof style === 'object' &&
	style !== null &&
	!isValidElement(style) &&
	Object.entries(style).some(([name, value]) => states.has(name) || namesState(value));

const known = new WeakMap<object, boolean>();

/** Tells a frame that looks different while it is hovered, focused or pressed. */
export const hasStateLook = (frame: ReactElement['type']): boolean => {
	if (typeof frame === 'string') {
		return false;
	}

	const found = known.get(frame);

	if (found !== undefined) {
		return found;
	}

	const { defaultProps, variants } = (frame as { staticConfig?: { defaultProps?: object; variants?: object } }).staticConfig ?? {};
	const has = namesState(defaultProps) || namesState(variants);
	known.set(frame, has);

	return has;
};
