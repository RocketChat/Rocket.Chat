import type { Value } from './literal.mts';
import { fontScale, themed } from './tokens.mts';

/** The short trailing text of a row, before the defaults of a frame: `ItemMeta`, and the time the sidebar draws itself. */
export const rowMeta: Record<string, Value> = {
	render: 'div',
	display: 'block',
	flexGrow: 0,
	flexShrink: 0,
	flexBasis: 'auto',
	whiteSpace: 'nowrap',
	color: themed('font-secondary-info'),
	...fontScale('c1'),
};

/** The emphasis of a highlighted row, which changes the weight of whatever step of the type scale a part is on. */
export const highlightedRow: Record<string, Value> = { color: themed('font-titles-labels'), fontWeight: '500' };
