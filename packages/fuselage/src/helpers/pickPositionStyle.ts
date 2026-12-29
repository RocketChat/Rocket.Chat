import type { CSSProperties } from 'react';

const positionKeys = ['position', 'top', 'right', 'bottom', 'left', 'zIndex', 'opacity', 'visibility', 'overflowY', 'width'] as const;

/** The inline style `Position` writes on the popup it places: where it sits, whether it shows, and the anchor's width. */
export type PositionStyle = Pick<CSSProperties, (typeof positionKeys)[number]>;

/** The keys of `PositionStyle` in a style, and none of the others, for a popup that takes no consumer `style`. */
export const pickPositionStyle = (style: PositionStyle | undefined): PositionStyle => {
	const picked: Record<string, unknown> = {};
	if (!style) {
		return picked;
	}
	for (const key of positionKeys) {
		if (style[key] !== undefined) {
			picked[key] = style[key];
		}
	}
	return picked;
};
