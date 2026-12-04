import type { ScreenZoom } from './screenZoom.js';
import {
	MAX_ZOOM_SCALE,
	UNZOOMED,
	WHOLE_VIEWER,
	confineTo,
	nextZoomStep,
	panBy,
	pictureExtent,
	previousZoomStep,
	screenZoomTransform,
	zoomTo,
} from './screenZoom.js';

// Where a point of the screen, measured from its centre before zooming, ends up from the viewer's centre.
const onScreen = ({ scale, x, y }: ScreenZoom, point: { x: number; y: number }) => ({ x: x + point.x * scale, y: y + point.y * scale });

describe('zoomTo', () => {
	it('zooms no further out than the whole screen, and no further in than the maximum', () => {
		expect(zoomTo(UNZOOMED, 0.5).scale).toBe(1);
		expect(zoomTo(UNZOOMED, 10).scale).toBe(MAX_ZOOM_SCALE);
	});

	// So a pinch or a ctrl+wheel zooms into whatever is under the pointer, rather than into the middle of the screen.
	it('keeps the point it zooms around where it was on screen', () => {
		const focus = { x: 0.25, y: -0.1 };
		const once = zoomTo(UNZOOMED, 2, focus);
		const twice = zoomTo(once, 3, focus);

		const point = { x: 0.25, y: -0.1 };
		expect(onScreen(once, point).x).toBeCloseTo(focus.x);
		expect(onScreen(once, point).y).toBeCloseTo(focus.y);
		expect(onScreen(twice, point).x).toBeCloseTo(focus.x);
		expect(onScreen(twice, point).y).toBeCloseTo(focus.y);
	});

	it('pulls the screen back in on zooming out, so it still covers the viewer', () => {
		const zoomed = { scale: 3, x: 1, y: -1 };

		expect(zoomTo(zoomed, 2)).toEqual({ scale: 2, x: 0.5, y: -0.5 });
	});

	it('centres the screen again once it is all in view', () => {
		const out = zoomTo({ scale: 2, x: 0.3, y: -0.2 }, 1);

		expect(out.scale).toBe(1);
		expect(out.x).toBeCloseTo(0);
		expect(out.y).toBeCloseTo(0);
	});
});

describe('panBy', () => {
	it('moves the zoomed screen', () => {
		expect(panBy({ scale: 2, x: 0, y: 0 }, 0.1, -0.2)).toEqual({ scale: 2, x: 0.1, y: -0.2 });
	});

	it('stops at the edge of the screen', () => {
		expect(panBy({ scale: 2, x: 0.4, y: 0 }, 0.3, -2)).toEqual({ scale: 2, x: 0.5, y: -0.5 });
	});

	// The same object, so moving against an edge, or a screen that is not zoomed, does not re-render.
	it('gives back the same zoom when the screen cannot move', () => {
		const atEdge = { scale: 2, x: 0.5, y: 0 };

		expect(panBy(UNZOOMED, 0.2, 0.2)).toBe(UNZOOMED);
		expect(panBy(atEdge, 0.1, 0)).toBe(atEdge);
	});
});

describe('pictureExtent', () => {
	it('is the whole viewer until the picture has a size', () => {
		expect(pictureExtent({ width: 1000, height: 500 }, { width: 0, height: 0 })).toBe(WHOLE_VIEWER);
	});

	it('is the part of the viewer a letterboxed picture covers', () => {
		expect(pictureExtent({ width: 1000, height: 500 }, { width: 800, height: 600 }).x).toBeCloseTo(2 / 3);
		expect(pictureExtent({ width: 1000, height: 500 }, { width: 800, height: 600 }).y).toBe(1);
		expect(pictureExtent({ width: 500, height: 500 }, { width: 1600, height: 800 })).toEqual({ x: 1, y: 0.5 });
	});
});

describe('confineTo', () => {
	// Bars beside the picture are not part of it: it only moves once it is wider than the viewer.
	it('keeps the picture centred on an axis it does not fill', () => {
		const extent = { x: 0.5, y: 1 };

		expect(confineTo({ scale: 1.5, x: 0.2, y: 0.2 }, extent)).toEqual({ scale: 1.5, x: 0, y: 0.2 });
		expect(confineTo({ scale: 3, x: 0.4, y: 0 }, extent)).toEqual({ scale: 3, x: 0.25, y: 0 });
	});

	it('gives back the same zoom when it is already over the viewer', () => {
		const zoom = { scale: 2, x: 0.5, y: -0.5 };

		expect(confineTo(zoom)).toBe(zoom);
	});
});

describe('screenZoomTransform', () => {
	it('leaves a screen that is not zoomed untransformed', () => {
		expect(screenZoomTransform(UNZOOMED)).toBeUndefined();
	});

	it('scales the screen and moves it by fractions of its own size', () => {
		expect(screenZoomTransform({ scale: 2, x: 0.25, y: -0.5 })).toBe('translate(25%, -50%) scale(2)');
	});
});

describe('zoom steps', () => {
	const stepsIn = () => {
		const steps = [UNZOOMED.scale];
		for (let { scale } = UNZOOMED; scale < MAX_ZOOM_SCALE; ) {
			scale = nextZoomStep(scale);
			steps.push(scale);
		}
		return steps;
	};

	it('steps by 25% up to 250%, then by 50% up to the maximum', () => {
		expect(stepsIn()).toEqual([1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4]);
	});

	it('steps back out the same way', () => {
		const steps = [MAX_ZOOM_SCALE];
		for (let scale = MAX_ZOOM_SCALE; scale > UNZOOMED.scale; ) {
			scale = previousZoomStep(scale);
			steps.push(scale);
		}

		expect(steps).toEqual(stepsIn().reverse());
	});

	// A pinch or the wheel leaves the zoom anywhere, and the buttons pick the steps up from there.
	it('goes to the nearest step either way from a zoom between steps', () => {
		expect(nextZoomStep(2.6)).toBe(3);
		expect(previousZoomStep(2.6)).toBe(2.5);
		expect(nextZoomStep(1.1)).toBe(1.25);
		expect(previousZoomStep(1.1)).toBe(1);
	});

	it('goes no further than the maximum or the unzoomed screen', () => {
		expect(nextZoomStep(MAX_ZOOM_SCALE)).toBe(MAX_ZOOM_SCALE);
		expect(previousZoomStep(UNZOOMED.scale)).toBe(UNZOOMED.scale);
	});
});
