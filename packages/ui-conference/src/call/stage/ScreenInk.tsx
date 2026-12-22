import { useScreenInk } from '../context.js';
import type { InkFrame, InkPen, InkShape } from '../lib/ink.js';
import type { ScreenShare } from '../lib/screenShares.js';
import InkCanvas from './InkCanvas.js';
import InkLayer from './InkLayer.js';

const NO_SHAPES: InkShape[] = [];

export type ScreenInkProps = {
	share: ScreenShare;
	/** The size of the shared picture; nothing is drawn until it is known. */
	frame: InkFrame | null;
	/** Set where the reader may draw on the screen, which is only ever their own. */
	pen?: InkPen;
};

/** What a screen's sharer drew over it, laid over its picture; for the sharer, the surface to draw more. */
const ScreenInk = ({ share, frame, pen }: ScreenInkProps) => {
	const { shapes, draw, erase } = useScreenInk();
	const drawn = shapes[share.id] ?? NO_SHAPES;

	if (!frame) {
		return null;
	}

	return pen ? (
		// A shape being drawn does not outlive the tool it was started with.
		<InkCanvas key={pen.tool} frame={frame} shapes={drawn} pen={pen} onDraw={draw} onErase={erase} />
	) : (
		<InkLayer frame={frame} shapes={drawn} />
	);
};

export default ScreenInk;
