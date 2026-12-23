import type { AriaAttributes, ReactNode } from 'react';

import type { ActionAccessibilityAttributes, LongPressEvents, PressEvents } from '../../types/Attributes.contract';

/** A frame the user can press. */
export type PressableContract = {
	/** The part's own props: the press handlers and, on React Native, the role and ARIA states it takes. */
	press: PressEvents &
		LongPressEvents &
		ActionAccessibilityAttributes &
		Pick<AriaAttributes, 'aria-checked'> & { disabled?: boolean; testID?: string };
	children: ReactNode;
	/** The frame is a text frame, which takes the press itself on React Native: its `Pressable` cannot sit inside text. */
	text?: boolean;
};
