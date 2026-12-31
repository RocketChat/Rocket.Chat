import type { InkShape } from './ink.js';
import { INK_MAX_POINTS, extendInkShape, inkPath, parseInkShape, putInkShape, startInkShape, toInkPoint } from './ink.js';

const frame = { width: 1600, height: 900 };

describe('toInkPoint', () => {
	// The same spot of the shared content has to come out as the same point whatever box the picture is shown in.
	it('finds the same point of the picture in viewers of different shapes', () => {
		// As wide as the picture is, so it fills the box.
		expect(toInkPoint({ x: 400, y: 225 }, { left: 0, top: 0, width: 1600, height: 900 }, frame)).toEqual([0.25, 0.25]);
		// Taller: the picture is 800x450, with bars of 175 above and below.
		expect(toInkPoint({ x: 300, y: 387.5 }, { left: 100, top: 100, width: 800, height: 800 }, frame)).toEqual([0.25, 0.25]);
		// Wider: the picture is 800x450, with bars of 400 on each side.
		expect(toInkPoint({ x: 600, y: 112.5 }, { left: 0, top: 0, width: 1600, height: 450 }, frame)).toEqual([0.25, 0.25]);
	});

	it('brings a point on the bars around the picture to its edge', () => {
		const viewer = { left: 0, top: 0, width: 800, height: 800 };

		expect(toInkPoint({ x: 400, y: 10 }, viewer, frame)).toEqual([0.5, 0]);
		expect(toInkPoint({ x: 900, y: 790 }, viewer, frame)).toEqual([1, 1]);
	});
});

describe('extendInkShape', () => {
	it('adds to a pen stroke each point far enough from the last', () => {
		const stroke = startInkShape('pen', 'red', [0.1, 0.1]);

		expect(extendInkShape(stroke, [0.1005, 0.1])).toBe(stroke);
		expect(extendInkShape(stroke, [0.2, 0.1]).points).toEqual([
			[0.1, 0.1],
			[0.2, 0.1],
		]);
	});

	it('keeps where any other shape started and moves its other end', () => {
		const dragged = extendInkShape(extendInkShape(startInkShape('rectangle', 'blue', [0.1, 0.1]), [0.2, 0.2]), [0.5, 0.4]);

		expect(dragged.points).toEqual([
			[0.1, 0.1],
			[0.5, 0.4],
		]);
	});
});

describe('putInkShape', () => {
	const circle: InkShape = { id: 'a', tool: 'circle', color: 'red', points: [[0, 0]] };
	const line: InkShape = { id: 'b', tool: 'line', color: 'red', points: [[0, 0]] };

	it('adds a shape after the ones already drawn', () => {
		expect(putInkShape([circle], line)).toEqual([circle, line]);
	});

	it('replaces the shape it is a later state of, where that one is', () => {
		const grown = { ...circle, points: [...circle.points, [1, 1] as [number, number]] };

		expect(putInkShape([circle, line], grown)).toEqual([grown, line]);
	});
});

describe('parseInkShape', () => {
	const shape = {
		id: 'a',
		tool: 'arrow',
		color: 'yellow',
		points: [
			[0, 0.5],
			[1, 0.25],
		],
	};

	it('reads a shape another client drew', () => {
		expect(parseInkShape({ ...shape, extra: true })).toEqual(shape);
	});

	// What arrives was written by another client, which may be newer, older or not ours at all.
	it.each([
		['nothing', null],
		['no id', { ...shape, id: '' }],
		['a tool it cannot draw', { ...shape, tool: 'sticker' }],
		['a colour it does not have', { ...shape, color: 'url(#evil)' }],
		['no points', { ...shape, points: [] }],
		['a point off the picture', { ...shape, points: [[0, 1.5]] }],
		['a point that is not one', { ...shape, points: [[0, '0']] }],
		['more points than a shape carries', { ...shape, points: Array.from({ length: INK_MAX_POINTS + 1 }, () => [0, 0]) }],
	])('drops a shape with %s', (_what, value) => {
		expect(parseInkShape(value)).toBeNull();
	});
});

describe('inkPath', () => {
	const shape = (tool: InkShape['tool'], points: InkShape['points']): InkShape => ({ id: 'a', tool, color: 'red', points });

	it('draws a pen stroke through each of its points, on the picture as it is sized', () => {
		expect(
			inkPath(
				shape('pen', [
					[0, 0],
					[0.5, 0.5],
					[1, 0],
				]),
				frame,
			),
		).toBe('M0 0L800 450L1600 0L1600 0');
		expect(
			inkPath(
				shape('pen', [
					[0, 0],
					[0.5, 0.5],
					[1, 0],
				]),
				{ width: 160, height: 90 },
			),
		).toBe('M0 0L80 45L160 0L160 0');
	});

	it('draws a pen stroke of one point as a dot', () => {
		expect(inkPath(shape('pen', [[0.5, 0.5]]), frame)).toBe('M800 450L800 450');
	});

	it('draws a line, a rectangle and an ellipse between the two ends of the drag', () => {
		const ends: InkShape['points'] = [
			[0.25, 0.2],
			[0.75, 0.6],
		];

		expect(inkPath(shape('line', ends), frame)).toBe('M400 180L1200 540');
		expect(inkPath(shape('rectangle', ends), frame)).toBe('M400 180H1200V540H400Z');
		expect(inkPath(shape('circle', ends), frame)).toBe('M400 360A400 180 0 1 0 1200 360A400 180 0 1 0 400 360');
	});

	it('draws an arrow with its head at the end of the drag', () => {
		// Pointing right along the middle: the head opens 30 degrees to each side, back from the tip.
		expect(
			inkPath(
				shape('arrow', [
					[0.25, 0.5],
					[0.75, 0.5],
				]),
				frame,
			),
		).toBe('M400 450L1200 450M1180.5 438.8L1200 450L1180.5 461.3');
	});
});
