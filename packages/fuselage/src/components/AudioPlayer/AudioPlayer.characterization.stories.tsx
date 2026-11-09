import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import type { MouseEvent } from 'react';
import { expect, fireEvent, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';

import AudioPlayer from './AudioPlayer.js';
import AudioPlayerControls from './AudioPlayerControls.js';
import { ariaSnapshot, classContract, expectForwards, isJsdom } from '../../testing/g0.js';

// G0 characterization of AudioPlayer and AudioPlayerControls on their develop implementation. A rewrite passes these
// unedited, in jest and in the compiled zero-runtime Storybook; see src/testing/README.md. The media never plays here: the
// stories drive the element's events and stub the methods that would start or reload it. The source is a tenth of a second
// of silence, so a browser loads its metadata instead of failing, and `settle` brings jsdom to the same state.
export default {
	title: 'Characterization/AudioPlayer',
	component: AudioPlayer,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof AudioPlayer>;

type Story = StoryObj<typeof AudioPlayer>;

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

const audioOf = (canvas: HTMLElement) => canvas.querySelector('audio') as HTMLAudioElement;

// The browser loads the metadata itself; jsdom loads nothing, so the story reports a duration the same as the file's
const settle = async (canvas: HTMLElement) => {
	const media = canvas.querySelector<HTMLMediaElement>('audio, video');
	if (!media) return;
	if (isJsdom()) {
		Object.defineProperty(media, 'duration', { configurable: true, value: 0.1 });
		await fireEvent.loadedMetadata(media);
	} else {
		await waitFor(() => expect(media.readyState).toBeGreaterThanOrEqual(HTMLMediaElement.HAVE_METADATA));
	}
	await waitFor(() => expect(canvas.querySelector('.rcx-audio-player__time')).toHaveTextContent('0:00 / 0:00'));
};

const forwardedRef = createRef<HTMLAudioElement>();

export const Forwarding: Story = {
	render: () => (
		<AudioPlayer
			ref={forwardedRef}
			src={SRC}
			className='consumer-class'
			id='player-id'
			title='player title'
			data-qa='player-qa'
			data-anything='anything'
			aria-label='player label'
			trackProps={{ src: 'captions.vtt', srcLang: 'en', label: 'English' }}
		/>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, '.rcx-audio-player', {
			'className': 'consumer-class',
			'id': 'player-id',
			'title': 'player title',
			'data-qa': 'player-qa',
			'data-anything': 'anything',
			'aria-label': 'player label',
		});

		// The ref is the audio element, not the root
		const audio = audioOf(canvasElement);
		await expect(forwardedRef.current).toBe(audio);
		await expect(audio).toHaveAttribute('preload', 'metadata');
		await expect(audio.querySelector('source')).toHaveAttribute('src', SRC);
		await expect(audio.querySelector('source')).toHaveAttribute('type', 'audio/mpeg');
		const track = audio.querySelector('track');
		await expect(track).toHaveAttribute('kind', 'captions');
		await expect(track).toHaveAttribute('srclang', 'en');
		await expect(track).toHaveAttribute('label', 'English');
	},
};

export const Controls: Story = {
	render: () => <AudioPlayer src={SRC} type={TYPE} />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const canvas = within(canvasElement);
		await expect(canvas.getByRole('button', { name: 'Play' })).toBeInTheDocument();
		await expect(canvas.getByRole('slider', { name: 'Audio Playback Range' })).toBeInTheDocument();
		await expect(canvas.getByText('0:00 / 0:00')).toBeInTheDocument();
		await expect(canvas.getByRole('button', { name: 'Change Playback Speed' })).toHaveTextContent('1x');
		await expect(canvas.queryByRole('link', { name: 'Download Audio File' })).not.toBeInTheDocument();
		await expect(audioOf(canvasElement).querySelector('source')).toHaveAttribute('type', TYPE);
	},
};

export const PlayAndPause: Story = {
	render: () => <AudioPlayer src={SRC} type={TYPE} playLabel='Start' pauseLabel='Stop' />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const media = stubMedia();
		try {
			const canvas = within(canvasElement);
			const audio = audioOf(canvasElement);
			const user = userEvent.setup();

			await user.click(canvas.getByRole('button', { name: 'Start' }));
			await expect(media.playSpy).toHaveBeenCalledTimes(1);

			await firePlay(audio);
			await waitFor(() => expect(canvas.getByRole('button', { name: 'Stop' })).toBeInTheDocument());

			await fireEvent.pause(audio);
			await waitFor(() => expect(canvas.getByRole('button', { name: 'Start' })).toBeInTheDocument());

			await firePlay(audio);
			await fireEvent.ended(audio);
			await waitFor(() => expect(canvas.getByRole('button', { name: 'Start' })).toBeInTheDocument());
		} finally {
			media.restore();
		}
	},
};

export const Loading: Story = {
	render: () => <AudioPlayer src={SRC} type={TYPE} loadingLabel='Fetching' />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const canvas = within(canvasElement);
		const audio = audioOf(canvasElement);

		await fireEvent.waiting(audio);
		const button = await canvas.findByRole('button', { name: 'Fetching' });
		await expect(button).toBeDisabled();

		await fireEvent.canPlay(audio);
		await waitFor(() => expect(canvas.getByRole('button', { name: 'Play' })).toBeEnabled());
	},
};

export const ErrorAndRetry: Story = {
	render: () => <AudioPlayer src={SRC} type={TYPE} errorLabel='Broken audio' retryLabel='Again' />,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		const media = stubMedia();
		try {
			const canvas = within(canvasElement);
			await fireEvent.error(audioOf(canvasElement));

			const alert = await canvas.findByRole('alert');
			await expect(alert).toHaveTextContent('Broken audio');
			await expect(canvas.queryByRole('slider')).not.toBeInTheDocument();

			await userEvent.setup().click(canvas.getByRole('button', { name: 'Again' }));
			await expect(media.loadSpy).toHaveBeenCalled();
			await waitFor(() => expect(canvas.queryByRole('alert')).not.toBeInTheDocument());
		} finally {
			media.restore();
		}
	},
};

export const Download: Story = {
	render: () => <AudioPlayer src={SRC} type={TYPE} download downloadAudioFileLabel='Save' />,
	play: async ({ canvasElement }) => {
		const link = within(canvasElement).getByRole('link', { name: 'Save' });
		await expect(link).toHaveAttribute('href', SRC);
		await expect(link).toHaveAttribute('download');
	},
};

const onTogglePlay = fn();
const onSeek = fn();
const onChangePlaybackSpeed = fn();
const onRetry = fn();
const onDownload = fn((event: MouseEvent<HTMLElement>) => event.preventDefault());

export const ControlsHandlers: Story = {
	render: () => (
		<AudioPlayerControls
			isPlaying={false}
			currentTime={30}
			durationTime={125}
			playbackSpeed={1.5}
			onTogglePlay={onTogglePlay}
			onSeek={onSeek}
			onChangePlaybackSpeed={onChangePlaybackSpeed}
			download
			downloadHref={SRC}
			onDownload={onDownload}
		/>
	),
	play: async ({ canvasElement }) => {
		[onTogglePlay, onSeek, onChangePlaybackSpeed, onDownload].forEach((spy) => spy.mockClear());
		const canvas = within(canvasElement);
		const user = userEvent.setup();

		await expect(canvas.getByText('0:30 / 2:05')).toBeInTheDocument();

		await user.click(canvas.getByRole('button', { name: 'Play' }));
		await expect(onTogglePlay).toHaveBeenCalledTimes(1);

		const speed = canvas.getByRole('button', { name: 'Change Playback Speed' });
		await expect(speed).toHaveTextContent('1.5x');
		await user.click(speed);
		await expect(onChangePlaybackSpeed).toHaveBeenCalledTimes(1);

		const slider = canvas.getByRole('slider', { name: 'Audio Playback Range' });
		slider.focus();
		await user.keyboard('{ArrowRight}');
		await waitFor(() => expect(onSeek).toHaveBeenLastCalledWith(31));

		await user.click(canvas.getByRole('link', { name: 'Download Audio File' }));
		await expect(onDownload).toHaveBeenCalledTimes(1);
	},
};

export const ControlsPlaying: Story = {
	render: () => (
		<AudioPlayerControls
			isPlaying
			loading
			currentTime={0}
			durationTime={0}
			playbackSpeed={1}
			onTogglePlay={onTogglePlay}
			onSeek={onSeek}
			onChangePlaybackSpeed={onChangePlaybackSpeed}
			pauseLabel='Halt'
		/>
	),
	play: async ({ canvasElement }) => {
		// Loading while playing keeps the button usable, under the pause label
		const button = within(canvasElement).getByRole('button', { name: 'Halt' });
		await expect(button).toBeEnabled();
		await expect(within(canvasElement).getByText('-:-- / -:--')).toBeInTheDocument();
	},
};

export const ControlsError: Story = {
	render: () => (
		<AudioPlayerControls
			isPlaying={false}
			error
			onRetry={onRetry}
			currentTime={0}
			durationTime={0}
			playbackSpeed={1}
			onTogglePlay={onTogglePlay}
			onSeek={onSeek}
			onChangePlaybackSpeed={onChangePlaybackSpeed}
		/>
	),
	play: async ({ canvasElement }) => {
		onRetry.mockClear();
		const canvas = within(canvasElement);
		await expect(canvas.getByRole('alert')).toHaveTextContent("Couldn't load audio");
		await userEvent.setup().click(canvas.getByRole('button', { name: 'Retry' }));
		await expect(onRetry).toHaveBeenCalledTimes(1);
	},
};

export const ControlsWaveform: Story = {
	render: () => (
		<div style={{ width: 320 }}>
			<AudioPlayerControls
				isPlaying={false}
				currentTime={10}
				durationTime={100}
				playbackSpeed={1}
				waveform={[0.1, 0.5, 1, 0.5, 0.1]}
				onTogglePlay={onTogglePlay}
				onSeek={onSeek}
				onChangePlaybackSpeed={onChangePlaybackSpeed}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		onSeek.mockClear();
		const slider = within(canvasElement).getByRole('slider', { name: 'Audio Playback Range' });
		await expect(slider).toHaveAttribute('type', 'range');
		await expect(slider).toHaveAttribute('aria-valuetext', '0:10');
		await expect(slider).toHaveValue('10');
		await fireEvent.change(slider, { target: { value: '42' } });
		await expect(onSeek).toHaveBeenLastCalledWith(42);
	},
};

const controlsProps = {
	currentTime: 0,
	durationTime: 60,
	playbackSpeed: 1,
	onTogglePlay,
	onSeek,
	onChangePlaybackSpeed,
};

const everyVariation = (
	<div>
		<AudioPlayer src={SRC} type={TYPE} download />
		<AudioPlayerControls {...controlsProps} isPlaying />
		<AudioPlayerControls {...controlsProps} isPlaying={false} loading />
		<AudioPlayerControls {...controlsProps} isPlaying={false} error onRetry={onRetry} />
		<AudioPlayerControls {...controlsProps} isPlaying={false} waveform={[0.5]} />
	</div>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- button "Play"',
				'- group "Audio Playback Range":',
				'  - slider "Audio Playback Range"',
				'- text: "0:00 / 0:00"',
				'- button "Change Playback Speed":',
				'  - text: "1"',
				'  - text: "x"',
				'- link "Download Audio File"',
				'- button "Pause"',
				'- group "Audio Playback Range":',
				'  - slider "Audio Playback Range"',
				'- text: "0:00 / 1:00"',
				'- button "Change Playback Speed":',
				'  - text: "1"',
				'  - text: "x"',
				'- button "Loading" [disabled]',
				'- group "Audio Playback Range":',
				'  - slider "Audio Playback Range"',
				'- text: "0:00 / 1:00"',
				'- button "Change Playback Speed":',
				'  - text: "1"',
				'  - text: "x"',
				'- alert:',
				'  - text: "Couldn\'t load audio"',
				'  - button "Retry"',
				'- button "Play"',
				'- slider "Audio Playback Range"',
				'- text: "0:00 / 1:00"',
				'- button "Change Playback Speed":',
				'  - text: "1"',
				'  - text: "x"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await settle(canvasElement);
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-audio-player rcx-box rcx-box--full',
				'root > div > div[0] > div: rcx-audio-player__controls rcx-box rcx-box--full',
				'root > div > div[0] > div > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary-info rcx-button--medium-square rcx-button--square',
				'root > div > div[0] > div > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-play-shape-filled',
				'root > div > div[0] > div > div[0]: rcx-audio-player__range rcx-box rcx-box--full',
				'root > div > div[0] > div > div[0] > div: rcx-slider rcx-slider--horizontal',
				'root > div > div[0] > div > div[0] > div > div: rcx-slider__track rcx-slider__track--horizontal rcx-slider__track--single',
				'root > div > div[0] > div > div[0] > div > div > div: rcx-slider__thumb rcx-slider__thumb--horizontal',
				'root > div > div[0] > div > div[1]: rcx-audio-player__time rcx-box rcx-box--full',
				'root > div > div[0] > div > div[2]: rcx-audio-player__speed rcx-box rcx-box--full',
				'root > div > div[0] > div > div[2] > button: rcx-box rcx-box--full rcx-button rcx-button--medium rcx-button--secondary',
				'root > div > div[0] > div > div[2] > button > span: rcx-button--content',
				'root > div > div[0] > div > a: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--medium-square rcx-button--square',
				'root > div > div[0] > div > a > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-download',
				'root > div > div[1]: rcx-audio-player__controls rcx-box rcx-box--full',
				'root > div > div[1] > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary-info rcx-button--medium-square rcx-button--square',
				'root > div > div[1] > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-pause-shape-filled',
				'root > div > div[1] > div[0]: rcx-audio-player__range rcx-box rcx-box--full',
				'root > div > div[1] > div[0] > div: rcx-slider rcx-slider--horizontal',
				'root > div > div[1] > div[0] > div > div: rcx-slider__track rcx-slider__track--horizontal rcx-slider__track--single',
				'root > div > div[1] > div[0] > div > div > div: rcx-slider__thumb rcx-slider__thumb--horizontal',
				'root > div > div[1] > div[1]: rcx-audio-player__time rcx-box rcx-box--full',
				'root > div > div[1] > div[2]: rcx-audio-player__speed rcx-box rcx-box--full',
				'root > div > div[1] > div[2] > button: rcx-box rcx-box--full rcx-button rcx-button--medium rcx-button--secondary',
				'root > div > div[1] > div[2] > button > span: rcx-button--content',
				'root > div > div[2]: rcx-audio-player__controls rcx-box rcx-box--full',
				'root > div > div[2] > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary-info rcx-button--medium-square rcx-button--square',
				'root > div > div[2] > button > span > div: rcx-box rcx-box--full rcx-throbber',
				'root > div > div[2] > button > span > div > span[0]: rcx-box rcx-box--full rcx-throbber__circle rcx-throbber__circle--inherit-color',
				'root > div > div[2] > button > span > div > span[1]: rcx-box rcx-box--full rcx-throbber__circle rcx-throbber__circle--inherit-color',
				'root > div > div[2] > button > span > div > span[2]: rcx-box rcx-box--full rcx-throbber__circle rcx-throbber__circle--inherit-color',
				'root > div > div[2] > div[0]: rcx-audio-player__range rcx-box rcx-box--full',
				'root > div > div[2] > div[0] > div: rcx-slider rcx-slider--horizontal',
				'root > div > div[2] > div[0] > div > div: rcx-slider__track rcx-slider__track--horizontal rcx-slider__track--single',
				'root > div > div[2] > div[0] > div > div > div: rcx-slider__thumb rcx-slider__thumb--horizontal',
				'root > div > div[2] > div[1]: rcx-audio-player__time rcx-audio-player__time--loading rcx-box rcx-box--full',
				'root > div > div[2] > div[2]: rcx-audio-player__speed rcx-box rcx-box--full',
				'root > div > div[2] > div[2] > button: rcx-box rcx-box--full rcx-button rcx-button--medium rcx-button--secondary',
				'root > div > div[2] > div[2] > button > span: rcx-button--content',
				'root > div > div[3]: rcx-audio-player__controls rcx-box rcx-box--full',
				'root > div > div[3] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-circle-exclamation',
				'root > div > div[3] > div: rcx-audio-player__error rcx-box rcx-box--full',
				'root > div > div[3] > button: rcx-box rcx-box--full rcx-button rcx-button--secondary rcx-button--small',
				'root > div > div[3] > button > span: rcx-button--content',
				'root > div > div[4]: rcx-audio-player__controls rcx-box rcx-box--full',
				'root > div > div[4] > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary-info rcx-button--medium-square rcx-button--square',
				'root > div > div[4] > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-play-shape-filled',
				'root > div > div[4] > div[0]: rcx-box rcx-box--full',
				'root > div > div[4] > div[0] > span: rcx-box rcx-box--full',
				'root > div > div[4] > div[0] > input: rcx-box rcx-box--full',
				'root > div > div[4] > div[1]: rcx-audio-player__time rcx-box rcx-box--full',
				'root > div > div[4] > div[2]: rcx-audio-player__speed rcx-box rcx-box--full',
				'root > div > div[4] > div[2] > button: rcx-box rcx-box--full rcx-button rcx-button--medium rcx-button--secondary',
				'root > div > div[4] > div[2] > button > span: rcx-button--content',
			].join('\n'),
		);
	},
};
