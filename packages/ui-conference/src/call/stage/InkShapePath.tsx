import { memo } from 'react';

import type { InkFrame, InkShape } from '../lib/ink.js';
import { INK_STROKE_WIDTH, inkPath } from '../lib/ink.js';
import { INK_COLOR_VALUES } from '../lib/inkColors.js';

/** How many times wider than the ink the eraser's target is, so a thin line is not a thin thing to hit. */
const ERASER_REACH = 6;

export type InkShapePathProps = {
	shape: InkShape;
	frame: InkFrame;
	onErase?: (shapeId: string) => void;
};

const InkShapePath = ({ shape, frame, onErase }: InkShapePathProps) => {
	const path = inkPath(shape, frame);
	const strokeWidth = INK_STROKE_WIDTH * frame.height;

	return (
		<>
			<path d={path} stroke={INK_COLOR_VALUES[shape.color]} strokeWidth={strokeWidth} />
			{onErase && (
				<path
					className='rcx-ink-layer__eraser-target'
					d={path}
					stroke='transparent'
					strokeWidth={strokeWidth * ERASER_REACH}
					onPointerDown={() => onErase(shape.id)}
					onPointerEnter={(event) => event.buttons === 1 && onErase(shape.id)}
				/>
			)}
		</>
	);
};

export default memo(InkShapePath);
