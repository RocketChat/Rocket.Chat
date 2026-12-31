import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fireEvent, spyOn, userEvent, waitFor, within } from 'storybook/test';

import { ariaSnapshot, classContract, isJsdom } from '../../testing/g0';
import VideoPlayer from './VideoPlayer';

// G0 characterization of VideoPlayer on its develop implementation. A rewrite passes these unedited, in jest and in the
// compiled zero-runtime Storybook; see src/testing/README.md. The media never plays here: the stories drive the element's
// events and stub the methods that would start or reload it. The source is a tenth of a second of silence, which a video
// element loads as well, so a browser loads its metadata instead of failing, and `settle` brings jsdom to the same state.
export default {
	title: 'Characterization/VideoPlayer',
	component: VideoPlayer,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof VideoPlayer>;

type Story = StoryObj<typeof VideoPlayer>;

// A tenth of a second of 8-bit mono silence at 3 kHz, as a WAV data URI
const silentWav = () => {
	const samples = 300;
	const bytes = new Uint8Array(44 + samples).fill(128);
	const view = new DataView(bytes.buffer);
	const ascii = (offset: number, text: string) => [...text].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
	ascii(0, 'RIFF');
	view.setUint32(4, 36 + samples, true);
	ascii(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, 3000, true);
	view.setUint32(28, 3000, true);
	view.setUint16(32, 1, true);
	view.setUint16(34, 8, true);
	ascii(36, 'data');
	view.setUint32(40, samples, true);
	return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
};

const SRC = silentWav();
const TYPE = 'audio/wav';

// `fireEvent.play` reads as a story's play function to the Storybook lint rule
const firePlay = (media: HTMLMediaElement) => fireEvent(media, new Event('play'));

const stubMedia = () => {
	const play = spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
	const pause = spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
	const load = spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
	return {
		playSpy: play,
		loadSpy: load,
		restore: () => {
			play.mockRestore();
			pause.mockRestore();
			load.mockRestore();
		},
	};
};

const videosOf = (canvas: HTMLElement) => [...canvas.querySelectorAll('video')];

// The browser loads the metadata itself; jsdom loads nothing, so the story reports a duration the same as the file's. A
// player that has its duration and has not started shows it in a badge.
const settle = async (canvas: HTMLElement) => {
	const videos = videosOf(canvas);
	for (const video of videos) {
		if (isJsdom()) {
			Object.defineProperty(video, 'duration', { configurable: true, value: 0.1 });
			await fireEvent.loadedMetadata(video);
		} else {
			await waitFor(() => expect(video.readyState).toBeGreaterThanOrEqual(HTMLMediaElement.HAVE_METADATA));
		}
	}
	await waitFor(() => expect(within(canvas).getAllByText('0:00')).toHaveLength(videos.length));
};

// Started and paused: the controls stay shown however long the pointer rests
const startPaused = async (video: HTMLVideoElement) => {
	await firePlay(video);
	await fireEvent.pause(video);
};

const forwardedRef = createRef<HTMLVideoElement>();

export const Forwarding: Story = {
	render: () => (
		<VideoPlayer ref={forwardedRef} src={SRC} type={TYPE} trackProps={{ src: 'captions.vtt', srcLang: 'en', label: 'English' }} />
	),
	play: async ({ canvasElement }) => {
		// The ref is the video element; the player takes no other attribute of its own
		const [video] = videosOf(canvasElement);
		await expect(forwardedRef.current).toBe(video);
		await expect(video).toHaveAttribute('preload', 'metadata');
		await expect(video).toHaveAttribute('playsinline');
		await expect(video.querySelector('source')).toHaveAttribute('src', SRC);
		await expect(video.querySelector('source')).toHaveAttribute('type', TYPE);
		const track = video.querySelector('track');
		await expect(track).toHaveAttribute('kind', 'captions');
		await expect(track).toHaveAttribute('srclang', 'en');
		await expect(track).toHaveAttribute('label', 'English');
	},
};

export const BeforeStart: Story = {
	render: () => <VideoPlayer src={SRC} type={TYPE} playLabel='Watch' />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const canvas = within(canvasElement);
		const [video] = videosOf(canvasElement);

		// Only the start button and the duration badge until the video plays; the video is not a tab stop yet
		await expect(canvas.getByRole('button', { name: 'Watch' })).toBeInTheDocument();
		await expect(canvas.getAllByRole('button')).toHaveLength(1);
		await expect(canvas.queryByRole('slider')).not.toBeInTheDocument();
		await expect(canvas.getByText('0:00')).toBeInTheDocument();
		await expect(video).not.toHaveAttribute('tabindex');
	},
};

export const Start: Story = {
	render: () => <VideoPlayer src={SRC} type={TYPE} />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const media = stubMedia();
		try {
			const canvas = within(canvasElement);
			const [video] = videosOf(canvasElement);

			await userEvent.setup().click(canvas.getByRole('button', { name: 'Play' }));
			await expect(media.playSpy).toHaveBeenCalledTimes(1);

			await firePlay(video);
			await waitFor(() => expect(canvas.getByRole('button', { name: 'Pause' })).toBeInTheDocument());
			await expect(canvas.getByRole('button', { name: 'Mute' })).toBeInTheDocument();
			await expect(canvas.getByRole('button', { name: 'Change Playback Speed, 1x' })).toHaveTextContent('1x');
			await expect(canvas.getByText('0:00 / 0:00')).toBeInTheDocument();
			await expect(canvas.queryByText('0:00')).not.toBeInTheDocument();
			await expect(video).toHaveAttribute('tabindex', '0');

			const range = canvas.getByRole('slider', { name: 'Video Playback Range' });
			await expect(range).toHaveAttribute('type', 'range');
			await expect(range).toHaveAttribute('min', '0');
			await expect(range).toHaveAttribute('max', '0.1');
			await expect(range).toHaveAttribute('step', '1');
			await expect(range).toHaveAttribute('aria-valuetext', '0:00');
			await expect(range).toHaveAttribute('tabindex', '0');
		} finally {
			media.restore();
		}
	},
};

export const ControlsActions: Story = {
	render: () => (
		<VideoPlayer
			src={SRC}
			type={TYPE}
			playLabel='Go'
			pauseLabel='Hold'
			muteLabel='Silence'
			unmuteLabel='Sound'
			changePlaybackSpeedLabel='Speed'
			videoPlaybackRangeLabel='Seek'
		/>
	),
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const media = stubMedia();
		try {
			const canvas = within(canvasElement);
			const [video] = videosOf(canvasElement);
			const user = userEvent.setup();

			await startPaused(video);
			await waitFor(() => expect(canvas.getByRole('button', { name: 'Go' })).toBeInTheDocument());
			await expect(canvas.getByRole('slider', { name: 'Seek' })).toBeInTheDocument();

			// The video never really plays, so it stays paused and the control asks it to play
			await user.click(canvas.getByRole('button', { name: 'Go' }));
			await expect(media.playSpy).toHaveBeenCalledTimes(1);
			await firePlay(video);
			await waitFor(() => expect(canvas.getByRole('button', { name: 'Hold' })).toBeInTheDocument());
			await fireEvent.pause(video);

			// Muting goes through the element, and the label follows the element's volume event
			await user.click(canvas.getByRole('button', { name: 'Silence' }));
			await expect(video.muted).toBe(true);
			await fireEvent.volumeChange(video);
			await waitFor(() => expect(canvas.getByRole('button', { name: 'Sound' })).toBeInTheDocument());

			// The speed steps by a quarter up to twice, then back to half, through the element's rate event
			const speed = canvas.getByRole('button', { name: /^Speed, / });
			const rates: string[] = [];
			for (let step = 0; step < 5; step++) {
				await user.click(speed);
				await fireEvent.rateChange(video);
				await waitFor(() => expect(speed).toHaveTextContent(`${video.playbackRate}x`));
				rates.push(speed.textContent ?? '');
			}
			await expect(rates).toEqual(['1.25x', '1.5x', '1.75x', '2x', '0.5x']);
		} finally {
			media.restore();
		}
	},
};

export const Loading: Story = {
	render: () => <VideoPlayer src={SRC} type={TYPE} loadingLabel='Buffering' />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const canvas = within(canvasElement);
		const [video] = videosOf(canvasElement);

		await fireEvent.waiting(video);
		await waitFor(() => expect(canvas.getByLabelText('Buffering')).toBeInTheDocument());
		await expect(canvas.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();

		await fireEvent.canPlay(video);
		await waitFor(() => expect(canvas.queryByLabelText('Buffering')).not.toBeInTheDocument());
		await expect(canvas.getByRole('button', { name: 'Play' })).toBeInTheDocument();
	},
};

export const ErrorAndRetry: Story = {
	render: () => <VideoPlayer src={SRC} type={TYPE} errorLabel='Broken video' retryLabel='Again' />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const media = stubMedia();
		try {
			const canvas = within(canvasElement);
			const [video] = videosOf(canvasElement);

			await startPaused(video);
			await fireEvent.error(video);
			const alert = await canvas.findByRole('alert');
			await expect(alert).toHaveTextContent('Broken video');
			await expect(canvas.queryByRole('slider')).not.toBeInTheDocument();
			await expect(video).not.toHaveAttribute('tabindex');

			// Retrying reloads, and shows the loading state until the metadata comes back
			await userEvent.setup().click(canvas.getByRole('button', { name: 'Again' }));
			await expect(media.loadSpy).toHaveBeenCalledTimes(1);
			await waitFor(() => expect(canvas.queryByRole('alert')).not.toBeInTheDocument());
			await expect(canvas.getByLabelText('Loading')).toBeInTheDocument();

			await fireEvent.loadedMetadata(video);
			await waitFor(() => expect(canvas.queryByLabelText('Loading')).not.toBeInTheDocument());
			await expect(canvas.getByRole('button', { name: 'Play' })).toBeInTheDocument();
		} finally {
			media.restore();
		}
	},
};

// Picture in picture and full screen are offered only where the document allows them: Chromium does, jsdom does not
const optionalControls = (document: Document) =>
	[
		document.pictureInPictureEnabled && { label: 'Picture in picture', icon: 'new-window' },
		document.fullscreenEnabled && { label: 'Full screen', icon: 'arrow-expand' },
	].filter((control): control is { label: string; icon: string } => Boolean(control));

const everyVariation = (
	<div>
		<VideoPlayer src={SRC} type={TYPE} />
		<VideoPlayer src={SRC} type={TYPE} />
		<VideoPlayer src={SRC} type={TYPE} />
	</div>
);

// Before start, started and paused, failed
const renderEveryState = async (canvas: HTMLElement) => {
	await settle(canvas);
	const [, started, failed] = videosOf(canvas);
	await startPaused(started);
	await fireEvent.error(failed);
	await waitFor(() => expect(within(canvas).getByRole('alert')).toBeInTheDocument());
};

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await renderEveryState(canvasElement);
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- button "Play"',
				'- text: "0:00"',
				'- slider "Video Playback Range"',
				'- button "Play"',
				'- button "Mute"',
				'- slider "Volume"',
				'- text: "0:00"',
				'- text: "/"',
				'- text: "0:00"',
				'- button "Change Playback Speed, 1x":',
				'  - text: "1"',
				'  - text: "x"',
				...optionalControls(canvasElement.ownerDocument).map(({ label }) => `- button "${label}"`),
				'- alert:',
				'  - text: "This video can\'t be played here"',
				'  - button "Retry"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await renderEveryState(canvasElement);
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-box rcx-box--full',
				'root > div > div[0] > video: rcx-box rcx-box--full',
				'root > div > div[0] > div: rcx-box rcx-box--full',
				'root > div > div[0] > div > button: rcx-box rcx-box--full',
				'root > div > div[0] > div > button > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-play-shape-filled',
				'root > div > div[0] > span: rcx-box rcx-box--full',
				'root > div > div[1]: rcx-box rcx-box--full',
				'root > div > div[1] > video: rcx-box rcx-box--full',
				'root > div > div[1] > div: rcx-box rcx-box--animated rcx-box--full',
				'root > div > div[1] > div > div[0]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[0] > div: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[0] > div > div[0]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[0] > div > div[1]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[0] > div > div[2]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[0] > div > div[3]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[0] > input: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > button[0]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-inverted rcx-button--medium-square rcx-button--square',
				'root > div > div[1] > div > div[1] > button[0] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-play-shape-filled',
				'root > div > div[1] > div > div[1] > div: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > div > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-inverted rcx-button--medium-square rcx-button--square',
				'root > div > div[1] > div > div[1] > div > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-volume',
				'root > div > div[1] > div > div[1] > div > div: rcx-box rcx-box--animated rcx-box--full',
				'root > div > div[1] > div > div[1] > div > div > div: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > div > div > div > div[0]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > div > div > div > div[1]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > div > div > div > div[2]: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > div > div > input: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > span: rcx-box rcx-box--full',
				'root > div > div[1] > div > div[1] > button[1]: rcx-box rcx-box--full',
				...optionalControls(canvasElement.ownerDocument).flatMap(({ icon }, index) => [
					`root > div > div[1] > div > div[1] > button[${index + 2}]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-inverted rcx-button--medium-square rcx-button--square`,
					`root > div > div[1] > div > div[1] > button[${index + 2}] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-${icon}`,
				]),
				'root > div > div[2]: rcx-box rcx-box--full',
				'root > div > div[2] > video: rcx-box rcx-box--full',
				'root > div > div[2] > div: rcx-box rcx-box--full',
				'root > div > div[2] > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-circle-exclamation',
				'root > div > div[2] > div > button: rcx-box rcx-box--full rcx-button rcx-button--secondary rcx-button--small',
				'root > div > div[2] > div > button > span: rcx-button--content',
			].join('\n'),
		);
	},
};
