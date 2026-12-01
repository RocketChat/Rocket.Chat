import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioSampleListener } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { formatMediaTime } from '../../helpers/formatMediaTime';
import { Icon } from '../Icon';
import { Throbber } from '../Throbber';

// ponytail: light only; hardcoded rcx tokens until theme context is wired
const ACCENT = '#156ff5';
const ACCENT_DISABLED = '#d1ebfe';
const SURFACE_TINT = '#f7f8fa';
const BORDER = '#ebecef';
const TRACK_BG = '#e4e7ea';
const TEXT_DEFAULT = '#2f343d';
const TEXT_SECONDARY = '#6c737a';
const TEXT_ANNOTATION = '#9ea2a8';
const BUTTON_SECONDARY = '#e4e7ea';
const LOAD_TIMEOUT_MS = 15000;

const BAR_WIDTH = 3;
const BAR_GAP = 1;
const BAR_MAX_H = 28;
const BAR_MIN_FRAC = 0.12;

// ponytail: deterministic placeholder bars from URL hash; replaced by real waveform data as audio plays
function placeholderBars(src: string, count: number): number[] {
	let h = 0;
	for (let i = 0; i < src.length; i++) h = ((h << 5) - h + src.charCodeAt(i)) | 0;
	return Array.from({ length: count }, () => {
		h = (h * 1103515245 + 12345) | 0;
		return 0.15 + 0.85 * (((h >>> 16) & 0x7fff) / 0x7fff);
	});
}

export type AudioPlayerProps = {
	src: string;
	type?: string;
	headers?: Record<string, string>;
	maxPlaybackSpeed?: number;
	minPlaybackSpeed?: number;
	playbackSpeedStep?: number;
	download?: boolean;
	playLabel?: string;
	pauseLabel?: string;
	audioPlaybackRangeLabel?: string;
	changePlaybackSpeedLabel?: string;
	downloadAudioFileLabel?: string;
	loadingLabel?: string;
	errorLabel?: string;
	retryLabel?: string;
};

function WaveformSeekBar({
	value,
	maxValue,
	onSeek,
	waveform,
	src,
	onBarCount,
}: {
	value: number;
	maxValue: number;
	onSeek: (time: number) => void;
	waveform: number[] | null;
	src: string;
	onBarCount?: (count: number) => void;
}) {
	const [width, setWidth] = useState(0);
	const progress = maxValue > 0 ? Math.min(value / maxValue, 1) : 0;
	const barCount = width > 0 ? Math.min(Math.max(8, Math.floor((width + BAR_GAP) / (BAR_WIDTH + BAR_GAP))), 128) : 0;
	const bars = waveform && waveform.length === barCount ? waveform : barCount > 0 ? placeholderBars(src, barCount) : [];

	const seekFromTouch = useCallback(
		(e: GestureResponderEvent) => {
			if (width <= 0 || maxValue <= 0) return;
			const x = Math.max(0, Math.min(e.nativeEvent.locationX, width));
			onSeek((x / width) * maxValue);
		},
		[width, maxValue, onSeek],
	);

	return (
		<View
			accessibilityRole='adjustable'
			style={{ flex: 1, height: BAR_MAX_H, justifyContent: 'center' }}
			onLayout={(e: LayoutChangeEvent) => {
				const w = e.nativeEvent.layout.width;
				setWidth(w);
				const count = Math.min(Math.max(8, Math.floor((w + BAR_GAP) / (BAR_WIDTH + BAR_GAP))), 128);
				onBarCount?.(count);
			}}
			onStartShouldSetResponder={() => maxValue > 0}
			onMoveShouldSetResponder={() => maxValue > 0}
			onResponderGrant={seekFromTouch}
			onResponderMove={seekFromTouch}
		>
			<View style={{ flexDirection: 'row', alignItems: 'center', height: BAR_MAX_H, gap: BAR_GAP }}>
				{bars.map((amp, i) => {
					const barCenter = (i + 0.5) / bars.length;
					const played = barCenter <= progress;
					return (
						<View
							key={i}
							style={{
								width: BAR_WIDTH,
								height: Math.max(BAR_MIN_FRAC, amp) * BAR_MAX_H,
								borderRadius: BAR_WIDTH / 2,
								backgroundColor: played ? ACCENT : TRACK_BG,
							}}
						/>
					);
				})}
			</View>
		</View>
	);
}

const AudioPlayer = ({
	src,
	headers,
	maxPlaybackSpeed = 2,
	minPlaybackSpeed = 0.5,
	playbackSpeedStep = 0.25,
	download = false,
	playLabel = 'Play',
	pauseLabel = 'Pause',
	changePlaybackSpeedLabel = 'Change Playback Speed',
	downloadAudioFileLabel = 'Download Audio File',
	loadingLabel = 'Loading',
	errorLabel = "Couldn't load audio",
	retryLabel = 'Retry',
}: AudioPlayerProps) => {
	const player = useAudioPlayer({ uri: src, headers }, { updateInterval: 250 });
	const status = useAudioPlayerStatus(player);
	const [playbackSpeed, setPlaybackSpeed] = useState(1);
	const [error, setError] = useState(false);
	const [waveform, setWaveform] = useState<number[] | null>(null);
	const amplitudeRef = useRef<Float64Array | null>(null);
	const barCountRef = useRef(0);

	const isPlaying = status.playing;
	const currentTime = status.currentTime;
	const durationTime = status.duration;
	const loading = !status.isLoaded || (status.isBuffering && !status.playing);
	const currentTimeRef = useRef(currentTime);
	const durationRef = useRef(durationTime);
	currentTimeRef.current = currentTime;
	durationRef.current = durationTime;

	useAudioSampleListener(player, (sample) => {
		const dur = durationRef.current;
		const buf = amplitudeRef.current;
		if (dur <= 0 || !buf || buf.length === 0) return;
		const idx = Math.min(Math.floor((currentTimeRef.current / dur) * buf.length), buf.length - 1);
		if (idx < 0) return;
		const frames = sample.channels[0]?.frames;
		if (!frames?.length) return;
		let sum = 0;
		for (let i = 0; i < frames.length; i++) sum += frames[i] * frames[i];
		const rms = Math.sqrt(sum / frames.length);
		if (rms > buf[idx]) buf[idx] = rms;
	});

	useEffect(() => {
		if (!isPlaying) return;
		const id = setInterval(() => {
			const buf = amplitudeRef.current;
			if (!buf || buf.length === 0) return;
			const max = buf.reduce((m, v) => (v > m ? v : m), 0) || 1;
			setWaveform(Array.from(buf, (v) => v / max));
		}, 500);
		return () => clearInterval(id);
	}, [isPlaying]);

	const onBarCountChange = useCallback((count: number) => {
		if (count === barCountRef.current) return;
		barCountRef.current = count;
		amplitudeRef.current = new Float64Array(count);
		setWaveform(null);
	}, []);

	useEffect(() => {
		void setAudioModeAsync({ playsInSilentMode: true });
	}, []);

	// expo-audio exposes no error state; a source that never loads is treated as failed
	useEffect(() => {
		if (status.isLoaded || error) return;
		const timer = setTimeout(() => setError(true), LOAD_TIMEOUT_MS);
		return () => clearTimeout(timer);
	}, [status.isLoaded, error]);

	const retry = () => {
		setError(false);
		player.replace({ uri: src, headers });
	};

	const togglePlay = () => {
		if (!status.isLoaded) return;
		try {
			if (status.playing) {
				player.pause();
				return;
			}
			if (status.didJustFinish || (durationTime > 0 && currentTime >= durationTime)) void player.seekTo(0);
			player.play();
		} catch {
			setError(true);
		}
	};

	const seek = useCallback(
		(time: number) => {
			void player.seekTo(time);
		},
		[player],
	);

	const cycleSpeed = () => {
		const next = playbackSpeed >= maxPlaybackSpeed ? minPlaybackSpeed : Math.min(playbackSpeed + playbackSpeedStep, maxPlaybackSpeed);
		setPlaybackSpeed(next);
		player.setPlaybackRate(next, 'high');
	};

	if (error) {
		return (
			<View style={wrapperStyle}>
				<Icon name='circle-exclamation' size='x20' color='danger' />
				<Text style={{ flex: 1, fontSize: 12, lineHeight: 16, color: TEXT_DEFAULT }}>{errorLabel}</Text>
				<Pressable
					onPress={retry}
					style={{ paddingHorizontal: 12, paddingVertical: 4, borderRadius: 4, backgroundColor: BUTTON_SECONDARY }}
				>
					<Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '500', color: TEXT_DEFAULT }}>{retryLabel}</Text>
				</Pressable>
			</View>
		);
	}

	const disabled = loading && !isPlaying;

	return (
		<View style={wrapperStyle}>
			<Pressable
				onPress={togglePlay}
				disabled={disabled}
				accessibilityLabel={disabled ? loadingLabel : isPlaying ? pauseLabel : playLabel}
				style={{
					width: 36,
					height: 36,
					borderRadius: 4,
					backgroundColor: disabled ? ACCENT_DISABLED : ACCENT,
					alignItems: 'center',
					justifyContent: 'center',
				}}
			>
				{loading ? (
					<Throbber size='x4' inheritColor />
				) : (
					<Icon name={isPlaying ? 'pause-shape-filled' : 'play-shape-filled'} size='x20' color='pure-white' />
				)}
			</Pressable>

			<WaveformSeekBar value={currentTime} maxValue={durationTime} onSeek={seek} waveform={waveform} src={src} onBarCount={onBarCountChange} />

			<Text style={{ fontSize: 12, lineHeight: 16, color: loading ? TEXT_ANNOTATION : TEXT_SECONDARY, flexShrink: 0 }}>
				{durationTime ? `${formatMediaTime(currentTime)} / ${formatMediaTime(durationTime)}` : '-:-- / -:--'}
			</Text>

			<Pressable
				onPress={cycleSpeed}
				accessibilityLabel={changePlaybackSpeedLabel}
				style={{ width: 48, paddingVertical: 4, borderRadius: 4, backgroundColor: BUTTON_SECONDARY, alignItems: 'center' }}
			>
				<Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '500', color: TEXT_DEFAULT }}>{playbackSpeed}x</Text>
			</Pressable>

			{download && (
				<Pressable
					onPress={() => void Linking.openURL(src)}
					accessibilityLabel={downloadAudioFileLabel}
					style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
				>
					<Icon name='download' size='x20' />
				</Pressable>
			)}
		</View>
	);
};

const wrapperStyle = {
	flexDirection: 'row' as const,
	alignItems: 'center' as const,
	gap: 12,
	padding: 8,
	maxWidth: 368,
	borderWidth: 1,
	borderColor: BORDER,
	borderRadius: 4,
	backgroundColor: SURFACE_TINT,
};

export default AudioPlayer;
