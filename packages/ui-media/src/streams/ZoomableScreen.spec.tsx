import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';

import ScreenZoomStepper from '../components/ScreenZoomStepper.js';
import { useScreenZoom } from './useScreenZoom.js';
import ZoomableScreen from './ZoomableScreen.js';

const LABEL = 'Ada Lovelace — screen';

// The screen and its zoom buttons, put together the way a viewer would.
const Viewer = ({ screenId, dragPans }: { screenId: string; dragPans?: boolean }) => {
	const { zoom, changeZoom, zoomIn, zoomOut, resetZoom, canZoomIn, canZoomOut } = useScreenZoom(screenId);

	return (
		<>
			<ZoomableScreen
				stream={{ id: screenId } as MediaStream}
				zoom={zoom}
				onZoomChange={changeZoom}
				dragPans={dragPans}
				aria-labelledby='screen-label'
			>
				<span>Drawn over the screen</span>
			</ZoomableScreen>
			<span id='screen-label'>{LABEL}</span>
			<ScreenZoomStepper
				percent={Math.round(zoom.scale * 100)}
				canZoomIn={canZoomIn}
				canZoomOut={canZoomOut}
				onZoomIn={zoomIn}
				onZoomOut={zoomOut}
				onReset={resetZoom}
			/>
		</>
	);
};

const renderViewer = ({ dragPans }: { dragPans?: boolean } = {}) =>
	render(<Viewer screenId='screen' dragPans={dragPans} />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', {
				Zoom: 'Zoom',
				Zoom_in: 'Zoom in',
				Zoom_out: 'Zoom out',
				Reset_zoom: 'Reset zoom',
				Zoom_level_percent: 'Zoom {{percent}}%',
				Screen_share_zoomed_hint: 'Drag, or use the arrow keys, to move around the zoomed screen',
			})
			.build(),
	});

const viewer = () => screen.getByRole('group', { name: LABEL });

// The zoom buttons start folded into one, which zooms in a step.
const magnifier = () => screen.getByRole('button', { name: 'Zoom' });

// Read back from the transform the picture and what is over it share: how far it is zoomed, and how far it has moved, in fractions of the viewer.
const zoomShown = () => {
	// oxlint-disable-next-line testing-library/no-node-access -- a video has no role, so no Testing Library query reaches it
	const transform = viewer().querySelector('video')?.parentElement?.style.transform ?? '';
	const [, x = '0', y = '0', scale = '1'] = /translate\((.+)%, (.+)%\) scale\((.+)\)/.exec(transform) ?? [];
	return { scale: Number(scale), x: Number(x) / 100, y: Number(y) / 100 };
};

// jsdom has no PointerEvent, so a mouse event stands in for one, carrying the pointer it came from.
const pointer = (type: string, clientX: number, clientY: number) =>
	Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY }), { pointerId: 1 });

beforeEach(() => {
	jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
	jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
	jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 500 } as DOMRect);
	Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { value: jest.fn(), configurable: true });
});

afterEach(() => {
	jest.restoreAllMocks();
});

it('zooms in from the magnifier, unfolding the zoom buttons until it is back at 100%', async () => {
	const user = userEvent.setup();
	renderViewer();
	expect(magnifier()).toHaveAttribute('aria-expanded', 'false');

	await user.click(magnifier());
	expect(zoomShown()).toEqual({ scale: 1.25, x: 0, y: 0 });
	expect(magnifier()).toHaveAttribute('aria-expanded', 'true');

	await user.click(screen.getByRole('button', { name: 'Zoom in' }));
	expect(zoomShown()).toEqual({ scale: 1.5, x: 0, y: 0 });

	await user.click(screen.getByRole('button', { name: 'Zoom out' }));
	await user.click(screen.getByRole('button', { name: 'Zoom out' }));
	expect(zoomShown()).toEqual({ scale: 1, x: 0, y: 0 });
	expect(magnifier()).toHaveAttribute('aria-expanded', 'false');
	expect(magnifier()).toHaveFocus();
});

it('stops zooming in at the most it zooms', async () => {
	const user = userEvent.setup();
	renderViewer();

	await user.click(magnifier());
	for (let step = 0; step < 9; step++) {
		await user.click(screen.getByRole('button', { name: 'Zoom in' }));
	}

	expect(zoomShown().scale).toBe(4);
	expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
});

// Disabled under the keyboard, a button would leave it with nothing focused.
it('hands focus to the other button when the focused one can go no further', async () => {
	const user = userEvent.setup();
	renderViewer();

	await user.tab();
	expect(magnifier()).toHaveFocus();
	await user.keyboard('{Enter}');
	expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
	await user.keyboard('{Enter>8/}');
	expect(zoomShown().scale).toBe(4);
	expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveFocus();

	// Back at 100% the buttons fold, and the focus goes back to the magnifier
	await user.keyboard('{Enter>9/}');
	expect(zoomShown().scale).toBe(1);
	expect(magnifier()).toHaveFocus();
});

// A zoom change shows only as a bigger picture, which a screen reader cannot tell.
it('announces how far it is zoomed once the zoom settles', async () => {
	renderViewer();
	expect(within(viewer()).getByRole('status')).toHaveTextContent('Zoom 100%');

	// A pinch is a burst of small ctrl+wheels; only where it ends is announced
	for (let step = 0; step < 5; step++) {
		fireEvent.wheel(viewer(), { ctrlKey: true, deltaY: -10, clientX: 500, clientY: 250 });
	}
	expect(within(viewer()).getByRole('status')).toHaveTextContent('Zoom 100%');

	await waitFor(() => expect(within(viewer()).getByRole('status')).toHaveTextContent(`Zoom ${Math.round(Math.exp(0.5) * 100)}%`));
});

it('starts another screen unzoomed', async () => {
	const user = userEvent.setup();
	const { rerender } = renderViewer();
	await user.click(magnifier());

	rerender(<Viewer screenId='another-screen' />);

	expect(zoomShown().scale).toBe(1);
	expect(magnifier()).toHaveAttribute('aria-expanded', 'false');
});

it('starts a screen unzoomed when it comes back after another', async () => {
	const user = userEvent.setup();
	const { rerender } = renderViewer();
	await user.click(magnifier());

	rerender(<Viewer screenId='another-screen' />);
	rerender(<Viewer screenId='screen' />);

	expect(zoomShown().scale).toBe(1);
	expect(magnifier()).toHaveAttribute('aria-expanded', 'false');
});

// A 2:1 viewer showing a 4:3 screen has bars at its sides, which are not part of the screen to move onto.
it('keeps a letterboxed screen centred until it is zoomed past its bars', async () => {
	jest.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(800);
	jest.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(600);
	const user = userEvent.setup();
	renderViewer();
	await user.click(magnifier());

	fireEvent(viewer(), pointer('pointerdown', 500, 250));
	fireEvent(viewer(), pointer('pointermove', 900, 200));

	expect(zoomShown()).toEqual({ scale: 1.25, x: 0, y: -0.1 });
});

// Moved to its edge before the screen's shape was known, the picture is shown pulled back; the buttons zoom from there.
it('zooms from where the screen is shown once its shape confines it', async () => {
	const user = userEvent.setup();
	renderViewer();
	await user.click(magnifier());
	for (let step = 0; step < 3; step++) {
		await user.click(screen.getByRole('button', { name: 'Zoom in' }));
	}
	fireEvent(viewer(), pointer('pointerdown', 500, 250));
	fireEvent(viewer(), pointer('pointermove', 1000, 250));
	expect(zoomShown()).toEqual({ scale: 2, x: 0.5, y: 0 });

	jest.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(800);
	jest.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(600);
	// oxlint-disable-next-line testing-library/no-node-access -- a video has no role, so no Testing Library query reaches it
	fireEvent.loadedMetadata(viewer().querySelector('video') as HTMLVideoElement);

	// A 4:3 picture in the 2:1 viewer is two thirds of its width, so at 200% only a sixth of the viewer overhangs each side
	expect(zoomShown().x).toBeCloseTo(1 / 6);

	await user.click(screen.getByRole('button', { name: 'Zoom in' }));
	expect(zoomShown().scale).toBe(2.25);
	expect(zoomShown().x).toBeCloseTo((1 / 6) * 1.125);
});

// Ctrl+wheel is also what a trackpad pinch arrives as.
it('zooms around the pointer on ctrl+wheel, and keeps the browser from zooming the page', () => {
	renderViewer();

	const handled = !fireEvent.wheel(viewer(), { ctrlKey: true, deltaY: -50, clientX: 750, clientY: 250 });

	// A quarter of the way right of the centre, the point under the pointer stays there as the screen grows.
	const scale = Math.exp(0.5);
	expect(handled).toBe(true);
	expect(zoomShown().scale).toBeCloseTo(scale);
	expect(zoomShown().x).toBeCloseTo(0.25 - 0.25 * scale);
	expect(zoomShown().y).toBe(0);
});

it('leaves a plain wheel to scroll', () => {
	renderViewer();

	const handled = !fireEvent.wheel(viewer(), { deltaY: -50 });

	expect(handled).toBe(false);
	expect(zoomShown().scale).toBe(1);
});

it('moves around the zoomed screen by dragging', async () => {
	const user = userEvent.setup();
	renderViewer();
	await user.click(magnifier());

	fireEvent(viewer(), pointer('pointerdown', 500, 250));
	fireEvent(viewer(), pointer('pointermove', 600, 200));
	fireEvent(viewer(), pointer('pointerup', 600, 200));
	fireEvent(viewer(), pointer('pointermove', 900, 500));

	expect(zoomShown()).toEqual({ scale: 1.25, x: 0.1, y: -0.1 });
});

it('leaves a drag to what is over the screen when dragging does not pan', async () => {
	const user = userEvent.setup();
	renderViewer({ dragPans: false });
	await user.click(magnifier());

	fireEvent(viewer(), pointer('pointerdown', 500, 250));
	fireEvent(viewer(), pointer('pointermove', 600, 200));

	expect(zoomShown()).toEqual({ scale: 1.25, x: 0, y: 0 });
});

it('zooms what is laid over the screen along with it', async () => {
	const user = userEvent.setup();
	renderViewer();
	await user.click(magnifier());

	// oxlint-disable-next-line testing-library/no-node-access -- the overlay and the picture share the element that carries the zoom
	expect(screen.getByText('Drawn over the screen').parentElement).toBe(viewer().querySelector('video')?.parentElement);
});

// The keyboard's way to do what dragging does, announced to whoever reaches the screen with it.
it('moves around the zoomed screen with the arrow keys once it has focus', async () => {
	const user = userEvent.setup();
	renderViewer();

	expect(viewer()).toHaveAttribute('tabindex', '-1');

	await user.click(magnifier());
	expect(viewer()).toHaveAttribute('tabindex', '0');
	// jsdom tabs onto inert elements, so the folded magnifier would sit between the screen and the zoom buttons
	act(() => viewer().focus());

	expect(viewer()).toHaveFocus();
	expect(viewer()).toHaveAccessibleDescription('Drag, or use the arrow keys, to move around the zoomed screen');

	await user.keyboard('{ArrowRight}{ArrowUp}');
	expect(zoomShown()).toEqual({ scale: 1.25, x: -0.1, y: 0.1 });
});

it('leaves the arrow keys held with a modifier to the browser', async () => {
	const user = userEvent.setup();
	renderViewer();
	await user.click(magnifier());
	act(() => viewer().focus());

	const defaultPrevented: boolean[] = [];
	const record = (event: KeyboardEvent) => event.key === 'ArrowLeft' && defaultPrevented.push(event.defaultPrevented);
	document.addEventListener('keydown', record);
	await user.keyboard('{Alt>}{ArrowLeft}{/Alt}');
	document.removeEventListener('keydown', record);

	expect(defaultPrevented).toEqual([false]);
	expect(zoomShown()).toEqual({ scale: 1.25, x: 0, y: 0 });
});

it('has no a11y violations while zoomed', async () => {
	const user = userEvent.setup();
	const { container } = renderViewer();
	await user.click(magnifier());

	expect(await axe(container)).toHaveNoViolations();
});

it('folds the zoom buttons back on reset, returning the focus to the magnifier', async () => {
	const user = userEvent.setup();
	renderViewer();
	await user.click(magnifier());
	await user.click(screen.getByRole('button', { name: 'Zoom in' }));

	await user.click(screen.getByRole('button', { name: 'Reset zoom' }));

	expect(zoomShown().scale).toBe(1);
	expect(magnifier()).toHaveAttribute('aria-expanded', 'false');
	expect(magnifier()).toHaveFocus();
});

// The zoom level stays in sight whenever it isn't 100%.
it('unfolds the zoom buttons when the screen is zoomed by a gesture, leaving the focus alone', () => {
	renderViewer();

	fireEvent.wheel(viewer(), { ctrlKey: true, deltaY: -50, clientX: 500, clientY: 250 });

	expect(magnifier()).toHaveAttribute('aria-expanded', 'true');
	expect(document.body).toHaveFocus();
});
