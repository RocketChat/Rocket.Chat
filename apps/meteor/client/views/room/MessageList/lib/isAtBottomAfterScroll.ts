export type ScrollPosition = {
	/** The scroller's scroll offset, in pixels. */
	offset: number;
	/** How far the bottom of the content is below the viewport, in pixels. */
	distance: number;
	/** How tall the scrollable content is, in pixels. */
	contentSize: number;
};

/**
 * Tells whether the list should still follow the latest messages after a scroll.
 *
 * Rows are measured after the list has already scrolled to them, so the content can grow or shrink,
 * and the browser can clamp the offset, moving the viewport away without the user going anywhere.
 * Only a scroll that moves the viewport up while the content keeps its size means the user left the
 * latest messages.
 */
export const isAtBottomAfterScroll = (
	following: boolean,
	position: ScrollPosition,
	previousPosition: ScrollPosition | undefined,
	threshold: number,
): boolean => {
	if (position.distance <= threshold) {
		return true;
	}

	if (!following || !previousPosition) {
		return following;
	}

	if (position.contentSize !== previousPosition.contentSize) {
		return true;
	}

	return !(position.offset < previousPosition.offset && position.distance > previousPosition.distance);
};
