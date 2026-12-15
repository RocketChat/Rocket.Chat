import { useCallback, useState } from 'react';

import type { ScreenZoom, ScreenZoomChange } from './screenZoom.js';
import { MAX_ZOOM_SCALE, UNZOOMED, nextZoomStep, previousZoomStep, zoomTo } from './screenZoom.js';

const sameZoom = (a: ScreenZoom, b: ScreenZoom) => a.scale === b.scale && a.x === b.x && a.y === b.y;

type ScreenZoomState = {
	zoom: ScreenZoom;
	changeZoom: (change: ScreenZoomChange) => void;
	zoomIn: () => void;
	zoomOut: () => void;
	resetZoom: () => void;
	canZoomIn: boolean;
	canZoomOut: boolean;
};

/** How far the shared screen `screenId` is zoomed into. Another screen starts unzoomed. */
export const useScreenZoom = (screenId: string): ScreenZoomState => {
	const [state, setState] = useState({ screenId, zoom: UNZOOMED });
	if (state.screenId !== screenId) {
		setState({ screenId, zoom: UNZOOMED });
	}
	const zoom = state.screenId === screenId ? state.zoom : UNZOOMED;

	const changeZoom = useCallback(
		(change: ScreenZoomChange) =>
			setState((prev) => {
				const current = prev.screenId === screenId ? prev.zoom : UNZOOMED;
				const next = change(current);
				return sameZoom(next, current) && prev.screenId === screenId ? prev : { screenId, zoom: next };
			}),
		[screenId],
	);

	const zoomIn = useCallback(() => changeZoom((zoom) => zoomTo(zoom, nextZoomStep(zoom.scale))), [changeZoom]);
	const zoomOut = useCallback(() => changeZoom((zoom) => zoomTo(zoom, previousZoomStep(zoom.scale))), [changeZoom]);

	const resetZoom = useCallback(() => changeZoom(() => UNZOOMED), [changeZoom]);

	return { zoom, changeZoom, zoomIn, zoomOut, resetZoom, canZoomIn: zoom.scale < MAX_ZOOM_SCALE, canZoomOut: zoom.scale > UNZOOMED.scale };
};
