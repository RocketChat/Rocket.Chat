import type { MouseEvent } from 'react';

import AudioPlayerControlsRow from './AudioPlayerControlsRow.js';
import AudioPlayerError from './AudioPlayerError.js';
import AudioPlayerRange from './AudioPlayerRange.js';
import AudioPlayerSpeed from './AudioPlayerSpeed.js';
import AudioPlayerTime from './AudioPlayerTime.js';
import AudioWaveform from './AudioWaveform.js';
import { formatMediaTime } from '../../helpers/formatMediaTime.js';
import { Button, Icon, IconButton } from '../../index.js';
import { Slider } from '../Slider/index.js';
import { Throbber } from '../Throbber/index.js';

export type AudioPlayerControlsProps = {
	isPlaying: boolean;
	currentTime: number;
	durationTime: number;
	playbackSpeed: number;
	onTogglePlay: () => void;
	onSeek: (time: number) => void;
	onChangePlaybackSpeed: () => void;
	/** Normalised peaks (0 to 1); when set, the seek control is drawn as a waveform. */
	waveform?: number[];
	/** The media is fetching data and can't play yet. */
	loading?: boolean;
	/** The media failed to load; replaces the controls with an error message. */
	error?: boolean;
	/** Shows a retry action next to the error message. */
	onRetry?: () => void;
	download?: boolean;
	downloadHref?: string;
	onDownload?: (event: MouseEvent<HTMLElement>) => void;
	playLabel?: string;
	pauseLabel?: string;
	loadingLabel?: string;
	errorLabel?: string;
	retryLabel?: string;
	audioPlaybackRangeLabel?: string;
	changePlaybackSpeedLabel?: string;
	downloadAudioFileLabel?: string;
};

/**
 * Presentational, fully controlled audio controls (play/pause, seek, elapsed
 * and total time, playback speed and optional download). It owns no `<audio>`
 * element and no playback state, so it can be driven by any source — a local
 * element or a shared/persistent one. `AudioPlayer` wraps this with its own
 * element for the common self-contained case.
 */
const AudioPlayerControls = ({
	isPlaying,
	currentTime,
	durationTime,
	playbackSpeed,
	onTogglePlay,
	onSeek,
	onChangePlaybackSpeed,
	waveform,
	loading = false,
	error = false,
	onRetry,
	download = false,
	downloadHref,
	onDownload,
	playLabel = 'Play',
	pauseLabel = 'Pause',
	loadingLabel = 'Loading',
	errorLabel = "Couldn't load audio",
	retryLabel = 'Retry',
	audioPlaybackRangeLabel = 'Audio Playback Range',
	changePlaybackSpeedLabel = 'Change Playback Speed',
	downloadAudioFileLabel = 'Download Audio File',
}: AudioPlayerControlsProps) => {
	if (error) {
		return (
			<AudioPlayerControlsRow role='alert'>
				<Icon name='circle-exclamation' size='x20' color='danger' />
				<AudioPlayerError>{errorLabel}</AudioPlayerError>
				{onRetry && (
					<Button variant='secondary' size='small' onClick={onRetry}>
						{retryLabel}
					</Button>
				)}
			</AudioPlayerControlsRow>
		);
	}

	const playAction = isPlaying
		? { label: pauseLabel, icon: 'pause-shape-filled' as const }
		: { label: playLabel, icon: 'play-shape-filled' as const };

	return (
		<AudioPlayerControlsRow>
			<IconButton
				variant='primary'
				size='medium'
				disabled={loading && !isPlaying}
				onClick={onTogglePlay}
				aria-label={loading && !isPlaying ? loadingLabel : playAction.label}
				icon={loading ? <Throbber size='x4' inheritColor /> : playAction.icon}
			/>
			{waveform?.length ? (
				<AudioWaveform
					aria-label={audioPlaybackRangeLabel}
					peaks={waveform}
					value={currentTime}
					maxValue={durationTime}
					onChange={onSeek}
				/>
			) : (
				<AudioPlayerRange>
					<Slider
						aria-label={audioPlaybackRangeLabel}
						showOutput={false}
						value={currentTime}
						maxValue={durationTime}
						onChange={(value) => onSeek(Array.isArray(value) ? value[0] : value)}
					/>
				</AudioPlayerRange>
			)}
			<AudioPlayerTime loading={loading}>
				{durationTime ? `${formatMediaTime(currentTime)} / ${formatMediaTime(durationTime)}` : '-:-- / -:--'}
			</AudioPlayerTime>
			<AudioPlayerSpeed>
				<Button variant='secondary' size='medium' onClick={onChangePlaybackSpeed} aria-label={changePlaybackSpeedLabel}>
					{playbackSpeed}x
				</Button>
			</AudioPlayerSpeed>
			{download && (
				<IconButton
					size='medium'
					is='a'
					href={downloadHref}
					download
					icon='download'
					aria-label={downloadAudioFileLabel}
					onClick={onDownload}
				/>
			)}
		</AudioPlayerControlsRow>
	);
};

export default AudioPlayerControls;
