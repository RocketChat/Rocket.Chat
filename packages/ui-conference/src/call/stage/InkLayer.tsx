import { css } from '@rocket.chat/css-in-js';
import { useStyle } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';

import type { InkFrame, InkShape } from '../lib/ink.js';
import InkShapePath from './InkShapePath.js';

const layerStyles = css`
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	pointer-events: none;
	touch-action: none;
	user-select: none;

	&.rcx-ink-layer--drawing {
		pointer-events: auto;
		cursor: crosshair;
	}

	& .rcx-ink-layer__eraser-target {
		pointer-events: stroke;
		cursor: pointer;
	}
`;

export type InkLayerProps = Pick<ComponentProps<'svg'>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'> & {
	frame: InkFrame;
	shapes: InkShape[];
	/** Whether the layer takes the pointer, as it does while the sharer draws on it. */
	drawing?: boolean;
	/** Offers each shape to be erased, by a press on it or a drag across it. */
	onErase?: (shapeId: string) => void;
};

/**
 * What a sharer drew, over the picture of their screen. It is letterboxed the way the picture is, so a shape covers
 * the same content whatever the size of the box both are in.
 */
const InkLayer = ({ frame, shapes, drawing = false, onErase, ...pointerHandlers }: InkLayerProps) => {
	const className = useStyle(layerStyles);

	return (
		<svg
			className={[className, drawing && 'rcx-ink-layer--drawing'].filter(Boolean).join(' ')}
			viewBox={`0 0 ${frame.width} ${frame.height}`}
			preserveAspectRatio='xMidYMid meet'
			fill='none'
			strokeLinecap='round'
			strokeLinejoin='round'
			aria-hidden
			{...pointerHandlers}
		>
			{shapes.map((shape) => (
				<InkShapePath key={shape.id} shape={shape} frame={frame} onErase={onErase} />
			))}
		</svg>
	);
};

export default InkLayer;
