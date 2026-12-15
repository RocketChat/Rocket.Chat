import type { Value } from './literal.mts';
import { fontScale, offScale, radius, space, themed } from './tokens.mts';

/** The surface a `Tile` paints, which `PopoverSurface` and `Dropdown` paint too. */
export const tileSurface: Record<string, Value> = {
	display: 'block',
	padding: space('x16'),
	color: themed('font-default'),
	borderRadius: radius('medium'),
	backgroundColor: themed('surface-light'),
	...fontScale('p2'),
};

const elevationBorder = { borderWidth: offScale(1), borderStyle: 'solid', borderColor: themed('shadow-elevation-border') };

/** The shadow and border of each elevation; the `nb` ones and `0` raise nothing. */
export const tileElevations: Record<string, Record<string, Value>> = {
	'0': {},
	'1': { boxShadow: `0 0 12px 0 ${themed('shadow-elevation-1')}`, ...elevationBorder },
	'2': {
		boxShadow: `0 0 2px 0 ${themed('shadow-elevation-2x')}, 0 0 12px 0 ${themed('shadow-elevation-2y')}`,
		...elevationBorder,
	},
	'1nb': {},
	'2nb': {},
};
