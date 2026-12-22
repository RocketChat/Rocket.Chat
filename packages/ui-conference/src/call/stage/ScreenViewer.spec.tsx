import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { ReactElement } from 'react';

import type { ScreenInk } from '../context.js';
import { ScreenInkProvider } from '../context.js';
import type { ScreenShare } from '../lib/screenShares.js';
import ScreenViewer from './ScreenViewer.js';

const LABEL = 'Ada Lovelace — screen';

const requestFullscreen = jest.fn();

const shareOf = (id: string) => ({ id, stream: { id } as MediaStream }) as ScreenShare;

const screenInk: ScreenInk = { shapes: {}, draw: jest.fn(), erase: jest.fn(), clear: jest.fn() };

const renderViewer = (ui: ReactElement = <ScreenViewer share={shareOf('screen')} label={LABEL} />) =>
	render(ui, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', {
				Zoom: 'Zoom',
				Zoom_in: 'Zoom in',
				Zoom_out: 'Zoom out',
				Reset_zoom: 'Reset zoom',
				Zoom_level_percent: 'Zoom {{percent}}%',
				Fullscreen: 'Fullscreen',
				Exit_fullscreen: 'Exit fullscreen',
				Screen_share_zoomed_hint: 'Drag, or use the arrow keys, to move around the zoomed screen',
			})
			.wrap((children) => <ScreenInkProvider value={screenInk}>{children}</ScreenInkProvider>)
			.build(),
	});

const viewer = () => screen.getByRole('group', { name: LABEL });

// The zoom buttons start folded into one, which zooms in a step.
const unfoldZoom = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Zoom' }));

beforeEach(() => {
	jest.clearAllMocks();
	Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true });
	requestFullscreen.mockResolvedValue(undefined);

	jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
	jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
	Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { value: requestFullscreen, configurable: true });
	Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
});

it('zooms into the screen it shows, named by its label', async () => {
	const user = userEvent.setup();
	renderViewer();

	await unfoldZoom(user);

	// oxlint-disable-next-line testing-library/no-node-access -- a video has no role, so no Testing Library query reaches it
	expect(viewer().querySelector('video')?.parentElement).toHaveStyle({ transform: 'translate(0%, 0%) scale(1.25)' });
});

// Fullscreen keeps whose screen it is and the controls over it, so zoom and leaving fullscreen stay at hand, and
// leaves the rest of the call out.
it('shows the screen fullscreen together with its label and controls, and nothing else', async () => {
	const user = userEvent.setup();
	renderViewer(
		<>
			<ScreenViewer share={shareOf('screen')} label={LABEL} />
			<button type='button'>Leave call</button>
		</>,
	);

	await user.click(screen.getByRole('button', { name: 'Fullscreen' }));

	const [target] = requestFullscreen.mock.contexts;
	expect(target).toContainElement(viewer());
	expect(target).toContainElement(screen.getByText(LABEL));
	expect(target).toContainElement(screen.getByRole('button', { name: 'Zoom' }));
	expect(target).toContainElement(screen.getByRole('button', { name: 'Fullscreen' }));
	expect(target).not.toContainElement(screen.getByRole('button', { name: 'Leave call' }));
});

it('tells its controls when the screen is fullscreen', async () => {
	const user = userEvent.setup();
	render(
		<ScreenViewer share={shareOf('screen')} label={LABEL}>
			{({ fullscreen }) => !fullscreen && <button type='button'>Pin</button>}
		</ScreenViewer>,
		{
			wrapper: mockAppRoot()
				.wrap((children) => <ScreenInkProvider value={screenInk}>{children}</ScreenInkProvider>)
				.build(),
		},
	);
	expect(screen.getByRole('button', { name: 'Pin' })).toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Fullscreen' }));
	const [target] = requestFullscreen.mock.contexts;
	Object.defineProperty(document, 'fullscreenElement', { value: target, configurable: true });
	act(() => {
		document.dispatchEvent(new Event('fullscreenchange'));
	});

	expect(screen.queryByRole('button', { name: 'Pin' })).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Fullscreen' })).toHaveAttribute('aria-pressed', 'true');
});

it('tells its controls when the screen is zoomed', async () => {
	const user = userEvent.setup();
	renderViewer(
		<ScreenViewer share={shareOf('screen')} label={LABEL}>
			{({ zoomed }) => !zoomed && <button type='button'>Annotate</button>}
		</ScreenViewer>,
	);
	expect(screen.getByRole('button', { name: 'Annotate' })).toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Zoom' }));
	expect(screen.queryByRole('button', { name: 'Annotate' })).not.toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Reset zoom' }));
	expect(screen.getByRole('button', { name: 'Annotate' })).toBeInTheDocument();
});

// Drawing and zooming take turns, so a drag or a wheel over the screen does one thing.
it('offers no zoom while the reader holds a tool to draw with', () => {
	renderViewer(<ScreenViewer share={shareOf('screen')} pen={{ tool: 'pen', color: 'red' }} label={LABEL} />);

	expect(screen.queryByRole('button', { name: 'Zoom' })).not.toBeInTheDocument();
	expect(fireEvent.wheel(viewer(), { ctrlKey: true, deltaY: -50 })).toBe(true);
	expect(screen.getByRole('button', { name: 'Fullscreen' })).toBeInTheDocument();
});

// Fullscreen only shows the drawing, so the screen zooms there even while a tool is held.
it('offers zoom again in fullscreen while the reader holds a tool', async () => {
	const user = userEvent.setup();
	renderViewer(<ScreenViewer share={shareOf('screen')} pen={{ tool: 'pen', color: 'red' }} label={LABEL} />);
	expect(screen.queryByRole('button', { name: 'Zoom' })).not.toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Fullscreen' }));
	const [target] = requestFullscreen.mock.contexts;
	Object.defineProperty(document, 'fullscreenElement', { value: target, configurable: true });
	act(() => {
		document.dispatchEvent(new Event('fullscreenchange'));
	});

	expect(screen.getByRole('button', { name: 'Zoom' })).toBeInTheDocument();
});

// Zoomed, the screen has no pencil to put the tool down with, so the way back to 100% has to stay.
it('keeps the zoom at hand, and the tool from drawing, on a screen left zoomed out of fullscreen', async () => {
	const user = userEvent.setup();
	renderViewer(<ScreenViewer share={shareOf('screen')} pen={{ tool: 'pen', color: 'red' }} label={LABEL} />);

	await user.click(screen.getByRole('button', { name: 'Fullscreen' }));
	const [target] = requestFullscreen.mock.contexts;
	Object.defineProperty(document, 'fullscreenElement', { value: target, configurable: true });
	act(() => {
		document.dispatchEvent(new Event('fullscreenchange'));
	});
	await unfoldZoom(user);
	Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true });
	act(() => {
		document.dispatchEvent(new Event('fullscreenchange'));
	});

	await user.click(screen.getByRole('button', { name: 'Reset zoom' }));
	expect(screen.queryByRole('button', { name: 'Zoom' })).not.toBeInTheDocument();
});

// Remounting it would drop the reader out of fullscreen and take the focus from under the keyboard.
it('starts another screen unzoomed, in the same viewer', async () => {
	const user = userEvent.setup();
	const { rerender } = renderViewer();
	await unfoldZoom(user);
	const shown = viewer();

	rerender(<ScreenViewer share={shareOf('another-screen')} label={LABEL} />);

	expect(viewer()).toBe(shown);
	// oxlint-disable-next-line testing-library/no-node-access -- a video has no role, so no Testing Library query reaches it
	expect(viewer().querySelector('video')?.style.transform).toBe('');
	// Unzoomed, the zoom buttons fold back into the magnifier, which keeps the focus
	expect(screen.getByRole('button', { name: 'Zoom' })).toHaveFocus();
});

it('offers no fullscreen where the browser has none', () => {
	Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true });
	renderViewer();

	expect(screen.queryByRole('button', { name: 'Fullscreen' })).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Zoom' })).toBeInTheDocument();
});

it('has no a11y violations while zoomed', async () => {
	const user = userEvent.setup();
	const { container } = renderViewer();
	await unfoldZoom(user);

	expect(await axe(container)).toHaveNoViolations();
});
