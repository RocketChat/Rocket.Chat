import { FocusScope } from '@react-aria/focus';
import { Box, ButtonGroup } from '@rocket.chat/fuselage';
import { FullscreenButton, ScreenZoomStepper, ZoomableScreen, useFullscreenToggle, useScreenZoom } from '@rocket.chat/ui-media';
import type { ReactNode } from 'react';
import { useId } from 'react';

import { useVideoFrameSize } from '../hooks/useVideoFrameSize.js';
import type { InkPen } from '../lib/ink.js';
import type { ScreenShare } from '../lib/screenShares.js';
import ScreenInk from './ScreenInk.js';
import { mainStreamStyles, screenControlsStyles, screenLabelStyles, screenOverlayBarStyles } from './stageStyles.js';

export type ScreenViewerProps = {
	share: ScreenShare;
	/** Set where the reader may draw on the screen, which is only ever their own. */
	pen?: InkPen;
	label: string;
	/** Controls over the screen, for whoever may act on it; some of them have no place while it is fullscreen or zoomed. */
	children?: ReactNode | ((state: { fullscreen: boolean; zoomed: boolean }) => ReactNode);
};

/**
 * A shared screen at the size of the stage, with what its sharer drew over it, to zoom into and show fullscreen.
 * Drawing and zooming take turns: it is not zoomed while a tool is held, nor drawn on while zoomed. Fullscreen only
 * shows the drawing. Muted: the screen's own audio, if any, plays with the rest of the call.
 */
const ScreenViewer = ({ share, pen, label, children }: ScreenViewerProps) => {
	const { stream } = share;
	const labelId = useId();
	const [frameRef, frame] = useVideoFrameSize();
	const { fullscreen, enabled: fullscreenEnabled, toggleFullscreen, targetRef } = useFullscreenToggle();
	const { zoom, changeZoom, zoomIn, zoomOut, resetZoom, canZoomIn, canZoomOut } = useScreenZoom(stream.id);
	const zoomed = canZoomOut;
	const inkPen = fullscreen || zoomed ? undefined : pen;
	const drawing = Boolean(inkPen?.tool);

	return (
		<Box className={mainStreamStyles} ref={targetRef}>
			{/* Fullscreen hides the rest of the call without taking it out of the tab order. */}
			<FocusScope contain={fullscreen}>
				<ZoomableScreen ref={frameRef} stream={stream} zoom={zoom} onZoomChange={changeZoom} zoomable={!drawing} aria-labelledby={labelId}>
					<ScreenInk share={share} frame={frame} pen={inkPen} />
				</ZoomableScreen>
				<Box className={screenOverlayBarStyles}>
					<Box id={labelId} className={screenLabelStyles} fontScale='c1'>
						{label}
					</Box>
					<Box className={screenControlsStyles}>
						<ButtonGroup>
							{!drawing && (
								<ScreenZoomStepper
									percent={Math.round(zoom.scale * 100)}
									canZoomIn={canZoomIn}
									canZoomOut={canZoomOut}
									onZoomIn={zoomIn}
									onZoomOut={zoomOut}
									onReset={resetZoom}
								/>
							)}
							{fullscreenEnabled && <FullscreenButton fullscreen={fullscreen} onToggle={toggleFullscreen} />}
						</ButtonGroup>
					</Box>
				</Box>
				{typeof children === 'function' ? children({ fullscreen, zoomed }) : children}
			</FocusScope>
		</Box>
	);
};

export default ScreenViewer;
