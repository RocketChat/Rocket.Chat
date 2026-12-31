export const INK_SHAPE_TOOLS = ['pen', 'circle', 'rectangle', 'line', 'arrow'] as const;
export const INK_COLORS = ['red', 'blue', 'yellow'] as const;

export type InkShapeTool = (typeof INK_SHAPE_TOOLS)[number];
export type InkTool = InkShapeTool | 'eraser';
export type InkColor = (typeof INK_COLORS)[number];

/** Fractions of the shared picture's width and height, so a shape lands on the same content at any size. */
export type InkPoint = [x: number, y: number];

/** A pen stroke is every point it went through; any other shape is the two ends of the drag that made it. */
export type InkShape = { id: string; tool: InkShapeTool; color: InkColor; points: InkPoint[] };

/** The shared picture, in its own pixels. */
export type InkFrame = { width: number; height: number };

/** What the sharer draws with; no tool while they are not drawing. */
export type InkPen = { tool: InkTool | null; color: InkColor };

/** A pen stroke longer than this continues as a new shape, which keeps every shape within one data-channel packet. */
export const INK_MAX_POINTS = 64;

const PRECISION = 10_000;
const MIN_PEN_STEP = 0.002;

/** Both as fractions of the picture's height, so ink is as heavy against the content at any size. */
export const INK_STROKE_WIDTH = 0.005;
const ARROW_HEAD_LENGTH = INK_STROKE_WIDTH * 5;
const ARROW_HEAD_ANGLE = Math.PI / 6;

const fraction = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * PRECISION) / PRECISION;

/** Where a point of the viewer falls on the picture letterboxed inside it. A point outside is brought to its edge. */
export const toInkPoint = (
	client: { x: number; y: number },
	viewer: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
	frame: InkFrame,
): InkPoint => {
	const scale = Math.min(viewer.width / frame.width, viewer.height / frame.height);
	const width = frame.width * scale;
	const height = frame.height * scale;
	const left = viewer.left + (viewer.width - width) / 2;
	const top = viewer.top + (viewer.height - height) / 2;
	return [fraction((client.x - left) / width), fraction((client.y - top) / height)];
};

export const startInkShape = (tool: InkShapeTool, color: InkColor, point: InkPoint): InkShape => ({
	id: Math.random().toString(36).slice(2, 10),
	tool,
	color,
	points: [point],
});

/** The shape after the pointer moved to `point`; the same shape when the move is too short to show. */
export const extendInkShape = (shape: InkShape, point: InkPoint): InkShape => {
	if (shape.tool !== 'pen') {
		return { ...shape, points: [shape.points[0], point] };
	}
	const [x, y] = shape.points[shape.points.length - 1];
	if (Math.hypot(point[0] - x, point[1] - y) < MIN_PEN_STEP) {
		return shape;
	}
	return { ...shape, points: [...shape.points, point] };
};

/** The shapes with `shape` added, or put in place of the one it is a later state of. */
export const putInkShape = (shapes: InkShape[], shape: InkShape): InkShape[] => {
	const known = shapes.some(({ id }) => id === shape.id);
	return known ? shapes.map((other) => (other.id === shape.id ? shape : other)) : [...shapes, shape];
};

const isInkPoint = (value: unknown): value is InkPoint =>
	Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && n >= 0 && n <= 1);

/** A shape as another client sent it, or null for anything that cannot be drawn. */
export const parseInkShape = (value: unknown): InkShape | null => {
	if (typeof value !== 'object' || value === null) {
		return null;
	}
	const { id, tool, color, points } = value as Record<string, unknown>;
	if (typeof id !== 'string' || !id || !INK_SHAPE_TOOLS.includes(tool as InkShapeTool) || !INK_COLORS.includes(color as InkColor)) {
		return null;
	}
	if (!Array.isArray(points) || points.length === 0 || points.length > INK_MAX_POINTS || !points.every(isInkPoint)) {
		return null;
	}
	return { id, tool: tool as InkShapeTool, color: color as InkColor, points };
};

const round = (value: number) => Math.round(value * 10) / 10;

const arrowHead = ([fromX, fromY]: InkPoint, [tipX, tipY]: InkPoint, length: number): string => {
	const angle = Math.atan2(tipY - fromY, tipX - fromX);
	const [left, right] = [angle + ARROW_HEAD_ANGLE, angle - ARROW_HEAD_ANGLE].map(
		(side) => `${round(tipX - length * Math.cos(side))} ${round(tipY - length * Math.sin(side))}`,
	);
	return `M${left}L${round(tipX)} ${round(tipY)}L${right}`;
};

export const inkPath = ({ tool, points }: InkShape, frame: InkFrame): string => {
	const pixels = points.map(([x, y]): InkPoint => [x * frame.width, y * frame.height]);
	const [start] = pixels;
	const end = pixels[pixels.length - 1];
	const [x1, y1, x2, y2] = [...start, ...end].map(round);

	switch (tool) {
		case 'pen':
			// A lone point is drawn to itself, which the round line cap turns into a dot.
			return `M${[...pixels, end].map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}`;
		case 'rectangle':
			return `M${x1} ${y1}H${x2}V${y2}H${x1}Z`;
		case 'circle': {
			const radii = `${round(Math.abs(end[0] - start[0]) / 2)} ${round(Math.abs(end[1] - start[1]) / 2)}`;
			const y = round((start[1] + end[1]) / 2);
			return `M${x1} ${y}A${radii} 0 1 0 ${x2} ${y}A${radii} 0 1 0 ${x1} ${y}`;
		}
		case 'arrow':
			return `M${x1} ${y1}L${x2} ${y2}${arrowHead(start, end, ARROW_HEAD_LENGTH * frame.height)}`;
		default:
			return `M${x1} ${y1}L${x2} ${y2}`;
	}
};
