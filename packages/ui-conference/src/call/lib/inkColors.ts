import colors from '@rocket.chat/fuselage-tokens/dist/colors.json' with { type: 'json' };

import type { InkColor } from './ink.js';

/* Fixed, not themed: ink sits over a shared picture, and everyone in the call has to see it in the same colour. */
export const INK_COLOR_VALUES: Record<InkColor, string> = {
	red: colors.r500,
	blue: colors.b500,
	yellow: colors.y500,
};
