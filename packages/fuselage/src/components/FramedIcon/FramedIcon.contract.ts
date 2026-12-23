import type { Keys as IconName } from '@rocket.chat/icons';

import type { IconContract, IconSize } from '../../primitives/Icon/Icon.contract';

/** The kinds a framed icon can stand for besides neutral; when several are given, the last one wins. */
export const framedIconKinds = ['info', 'success', 'warning', 'danger'] as const;

/** A glyph on a tinted square, colored by the state it stands for. It goes beside text, never alone. */
export type FramedIconContract = Omit<IconContract, 'name' | 'color' | 'size'> & {
	icon: IconName;
	/** Without it, the glyph is x20. */
	size?: IconSize;
	info?: boolean;
	success?: boolean;
	warning?: boolean;
	danger?: boolean;
	/** The kind without any of the others; it needs no prop. */
	neutral?: boolean;
};
