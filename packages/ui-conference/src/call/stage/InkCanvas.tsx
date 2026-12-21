import type { PointerEvent } from 'react';
import { useMemo, useRef, useState } from 'react';

import type { InkFrame, InkPen, InkShape } from '../lib/ink.js';
import { INK_MAX_POINTS, extendInkShape, putInkShape, startInkShape, toInkPoint } from '../lib/ink.js';
import InkLayer from './InkLayer.js';

/** How often a shape still being drawn is handed over, so the others watch it take form without a message per move. */
const DRAFT_INTERVAL_MS = 50;

export type InkCanvasProps = {
	frame: InkFrame;
	shapes: InkShape[];
	pen: InkPen;
	/** Called as a shape takes form, each time with all of it under the same id, and once more when it is finished. */
	onDraw: (shape: InkShape) => void;
	onErase: (shapeId: string) => void;
};

/** A touch stays with what it landed on; let go of, it reaches every shape it is dragged across. */
const letGo = (event: PointerEvent<SVGSVGElement>) => {
	// The call can be in a window of its own, whose elements are not instances of this window's Element.
	const target = event.target as Element;
	if (target.hasPointerCapture(event.pointerId)) {
		target.releasePointerCapture(event.pointerId);
	}
};

/** The sharer's own screen as a surface to draw on with the tool they picked. */
const InkCanvas = ({ frame, shapes, pen, onDraw, onErase }: InkCanvasProps) => {
	const [draft, setDraft] = useState<InkShape | null>(null);
	// Read by the pointer handlers, which can run more than once between two renders.
	const draftRef = useRef<InkShape | null>(null);
	// A shape is drawn by the pointer that started it: a second finger or a resting palm neither moves nor ends it.
	const drawnBy = useRef<number | null>(null);
	const handedOverAt = useRef(0);

	const shown = useMemo(() => (draft ? putInkShape(shapes, draft) : shapes), [shapes, draft]);

	if (!pen.tool) {
		return <InkLayer frame={frame} shapes={shapes} />;
	}

	if (pen.tool === 'eraser') {
		return <InkLayer frame={frame} shapes={shapes} drawing onErase={onErase} onPointerDown={letGo} />;
	}

	const { tool, color } = pen;

	const pointOf = (event: PointerEvent<SVGSVGElement>) =>
		toInkPoint({ x: event.clientX, y: event.clientY }, event.currentTarget.getBoundingClientRect(), frame);

	const handOver = (shape: InkShape, now: number) => {
		handedOverAt.current = now;
		onDraw(shape);
	};

	const sketch = (shape: InkShape | null) => {
		draftRef.current = shape;
		setDraft(shape);
	};

	const start = (event: PointerEvent<SVGSVGElement>) => {
		if (event.button !== 0 || draftRef.current) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		drawnBy.current = event.pointerId;
		const shape = startInkShape(tool, color, pointOf(event));
		sketch(shape);
		handOver(shape, event.timeStamp);
	};

	const move = (event: PointerEvent<SVGSVGElement>) => {
		const { current } = draftRef;
		if (!current || event.pointerId !== drawnBy.current) return;

		const point = pointOf(event);
		const shape = extendInkShape(current, point);
		if (shape === current) return;

		if (shape.points.length === INK_MAX_POINTS) {
			handOver(shape, event.timeStamp);
			sketch(startInkShape(tool, color, point));
			return;
		}

		sketch(shape);
		if (event.timeStamp - handedOverAt.current >= DRAFT_INTERVAL_MS) {
			handOver(shape, event.timeStamp);
		}
	};

	const finish = (event: PointerEvent<SVGSVGElement>) => {
		const { current } = draftRef;
		if (!current || event.pointerId !== drawnBy.current) return;
		handOver(current, event.timeStamp);
		sketch(null);
	};

	return (
		<InkLayer
			frame={frame}
			shapes={shown}
			drawing
			onPointerDown={start}
			onPointerMove={move}
			onPointerUp={finish}
			onPointerCancel={finish}
		/>
	);
};

export default InkCanvas;
