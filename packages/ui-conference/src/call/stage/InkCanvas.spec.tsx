import { render } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import type { InkPen, InkShape } from '../lib/ink.js';
import { INK_MAX_POINTS } from '../lib/ink.js';
import InkCanvas from './InkCanvas.js';

const frame = { width: 1600, height: 900 };
const circle: InkShape = {
	id: 'circle',
	tool: 'circle',
	color: 'blue',
	points: [
		[0.1, 0.1],
		[0.3, 0.3],
	],
};

const onDraw = jest.fn<void, [InkShape]>();
const onErase = jest.fn();

type Spot = { clientX: number; clientY: number };

/** A viewer of 800x450 at the corner of the page, which the picture fills: a pixel is 1/800 by 1/450 of it. */
const renderCanvas = (pen: InkPen, shapes: InkShape[] = []) => {
	const { container } = render(<InkCanvas frame={frame} shapes={shapes} pen={pen} onDraw={onDraw} onErase={onErase} />);
	// The layer is kept out of the accessibility tree, so no query by role or text reaches it or its shapes.
	// oxlint-disable-next-line testing-library/no-container, testing-library/no-node-access -- see above
	const surface = container.querySelector('svg') as SVGSVGElement;
	surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 450 }) as DOMRect;
	surface.setPointerCapture = jest.fn();
	// jsdom has no pointer capture.
	Element.prototype.hasPointerCapture ??= () => false;

	const user = userEvent.setup();
	return {
		user,
		surface,
		// oxlint-disable-next-line testing-library/no-node-access -- the shapes are not in the accessibility tree either
		paths: () => [...surface.querySelectorAll('path')],
		press: (at: Spot, ...through: Spot[]) =>
			user.pointer([{ keys: '[MouseLeft>]', target: surface, coords: at }, ...through.map((coords) => ({ target: surface, coords }))]),
		release: () => user.pointer({ keys: '[/MouseLeft]' }),
	};
};

const lastDrawn = () => onDraw.mock.calls[onDraw.mock.calls.length - 1][0];

beforeEach(() => {
	onDraw.mockClear();
	onErase.mockClear();
});

it('hands over a shape dragged out with the tool and colour picked, in fractions of the picture', async () => {
	const { press, release } = renderCanvas({ tool: 'rectangle', color: 'yellow' });

	await press({ clientX: 80, clientY: 45 }, { clientX: 400, clientY: 225 });
	await release();

	expect(lastDrawn()).toEqual({
		id: expect.any(String),
		tool: 'rectangle',
		color: 'yellow',
		points: [
			[0.1, 0.1],
			[0.5, 0.5],
		],
	});
});

// The others watch a shape take form, so every state of it has to arrive as the same shape.
it('hands over a shape under the same id from the press to the release', async () => {
	const { press, release } = renderCanvas({ tool: 'pen', color: 'red' });

	await press({ clientX: 80, clientY: 45 }, { clientX: 160, clientY: 90 });
	await release();

	const ids = new Set(onDraw.mock.calls.map(([shape]) => shape.id));
	expect(onDraw.mock.calls.length).toBeGreaterThan(1);
	expect(ids.size).toBe(1);
	expect(lastDrawn().points).toEqual([
		[0.1, 0.1],
		[0.2, 0.2],
	]);
});

it('shows the shape being drawn before it is finished', async () => {
	const { paths, press, release } = renderCanvas({ tool: 'line', color: 'red' }, [circle]);

	await press({ clientX: 0, clientY: 0 }, { clientX: 800, clientY: 450 });

	expect(paths().map((path) => path.getAttribute('d'))).toContain('M0 0L1600 900');
	await release();
});

// A shape has to fit a data-channel packet, so a long stroke carries on as another shape from where it filled up.
it('continues a pen stroke that filled up as a new shape from its last point', async () => {
	const { press, release } = renderCanvas({ tool: 'pen', color: 'red' });

	const steps = Array.from({ length: INK_MAX_POINTS }, (_, step) => ({ clientX: (step + 1) * 8, clientY: 0 }));
	await press({ clientX: 0, clientY: 0 }, ...steps);
	await release();

	const shapes = new Map(onDraw.mock.calls.map(([shape]) => [shape.id, shape]));
	const [first, second] = [...shapes.values()];
	expect(shapes.size).toBe(2);
	expect(first.points).toHaveLength(INK_MAX_POINTS);
	expect(second.points[0]).toEqual(first.points[INK_MAX_POINTS - 1]);
});

// The sharer's own screen is theirs to look at too: without a tool the layer is not in the pointer's way.
it('lets the pointer through while no tool is picked', () => {
	const { surface } = renderCanvas({ tool: null, color: 'red' });

	expect(surface).toHaveStyle({ pointerEvents: 'none' });
});

it('erases the shape the eraser is pressed on', async () => {
	const { user, paths } = renderCanvas({ tool: 'eraser', color: 'red' }, [circle]);

	await user.click(paths()[1]);

	expect(onErase).toHaveBeenCalledWith('circle');
	expect(onDraw).not.toHaveBeenCalled();
});

// A palm resting on a touch screen, or a second finger, is another pointer over the same surface.
it('keeps a shape to the pointer that started it', async () => {
	const { user, surface, press, release } = renderCanvas({ tool: 'line', color: 'red' });

	await press({ clientX: 80, clientY: 45 });
	await user.pointer([
		{ keys: '[TouchA>]', target: surface, coords: { clientX: 400, clientY: 225 } },
		{ pointerName: 'TouchA', target: surface, coords: { clientX: 600, clientY: 300 } },
		{ keys: '[/TouchA]' },
	]);
	await user.pointer({ target: surface, coords: { clientX: 160, clientY: 90 } });
	await release();

	expect(new Set(onDraw.mock.calls.map(([shape]) => shape.id)).size).toBe(1);
	expect(lastDrawn().points).toEqual([
		[0.1, 0.1],
		[0.2, 0.2],
	]);
});

// A touch is captured by what it lands on, and would cross every other shape without entering any.
it('lets go of the pointer the eraser is pressed with, so a drag reaches the shapes it crosses', async () => {
	const { user, paths } = renderCanvas({ tool: 'eraser', color: 'red' }, [circle]);
	const [, target] = paths();
	target.hasPointerCapture = () => true;
	target.releasePointerCapture = jest.fn();

	await user.pointer({ keys: '[TouchA>]', target });

	expect(target.releasePointerCapture).toHaveBeenCalledTimes(1);
});
