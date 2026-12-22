import { render } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import type { ScreenInk as ScreenInkValue } from '../context.js';
import { ScreenInkProvider } from '../context.js';
import type { InkPen } from '../lib/ink.js';
import type { ScreenShare } from '../lib/screenShares.js';
import ScreenInk from './ScreenInk.js';

const frame = { width: 1600, height: 900 };
const share = { id: 'me', stream: {} as MediaStream, isLocal: true } satisfies ScreenShare;
const draw = jest.fn();
const screenInk: ScreenInkValue = { shapes: {}, draw, erase: jest.fn(), clear: jest.fn() };

const inkWith = (pen: InkPen) => (
	<ScreenInkProvider value={screenInk}>
		<ScreenInk share={share} frame={frame} pen={pen} />
	</ScreenInkProvider>
);

// The layer is kept out of the accessibility tree, so no query by role or text reaches it.
// oxlint-disable-next-line testing-library/no-node-access -- see above
const surfaceIn = (container: HTMLElement) => container.querySelector('svg') as SVGSVGElement;

// The menu answers the keyboard, and another finger, while the pointer is still down on the screen.
it('drops the shape being drawn when its tool is put down', async () => {
	const user = userEvent.setup();
	Element.prototype.setPointerCapture = jest.fn();
	const { container, rerender } = render(inkWith({ tool: 'line', color: 'red' }));

	await user.pointer({ keys: '[MouseLeft>]', target: surfaceIn(container), coords: { clientX: 10, clientY: 10 } });
	rerender(inkWith({ tool: null, color: 'red' }));
	rerender(inkWith({ tool: 'line', color: 'red' }));
	draw.mockClear();
	await user.pointer({ target: surfaceIn(container), coords: { clientX: 90, clientY: 90 } });

	expect(draw).not.toHaveBeenCalled();
	// oxlint-disable-next-line testing-library/no-node-access -- the shapes are not in the accessibility tree either
	expect(surfaceIn(container).querySelector('path')).not.toBeInTheDocument();
});
