import type { Keys as IconName } from '@rocket.chat/icons';
import type { AriaAttributes, AriaRole } from 'react';

export const iconSizes = [12, 15, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 60, 64] as const;

/** A step of the icon scale. */
export type IconSize = `x${(typeof iconSizes)[number]}`;

/** An icon of the set. It is hidden from assistive technology, unless the caller sets `aria-hidden`. */
export type IconContract = {
	name: IconName;
	/** Without it, the icon takes the size of the text around it, or `x16` on native, where text inherits none. */
	size?: IconSize;
	role?: AriaRole;
} & Pick<AriaAttributes, 'aria-hidden'>;
