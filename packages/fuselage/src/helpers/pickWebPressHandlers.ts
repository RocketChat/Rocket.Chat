import type { MouseEvent } from 'react';

import type { PressEvents } from '../types/Attributes.contract.js';
import type { WebPressAlias } from '../types/WebAttributes.js';

type WebPressHandlers<TElement extends Element> = {
	onClick?: (event: MouseEvent<TElement>) => void;
};

/**
 * Adapts the platform-neutral `onPress` to a web click handler, keeping the deprecated `onClick` alias working.
 *
 * One of the `safeCalls` of the `rocket.chat/render-element-spread` lint rule: it never returns a `className`, so the
 * rule lets it be spread on a render element.
 */
export const pickWebPressHandlers = <TElement extends Element>({
	onPress,
	onClick,
}: PressEvents & WebPressAlias<TElement>): WebPressHandlers<TElement> => {
	if (!onPress && !onClick) {
		return {};
	}

	return {
		onClick: (event) => {
			onClick?.(event);
			onPress?.();
		},
	};
};
