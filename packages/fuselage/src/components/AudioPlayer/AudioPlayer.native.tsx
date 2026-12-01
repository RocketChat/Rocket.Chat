import { Audio, type AVPlaybackStatus } from 'expo-av';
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
const PURE_WHITE = '#ffffff';

export type AudioPlayerProps = {
	src: string;
	type?: string;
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

function NativeSeekSlider({ value, maxValue, onSeek }: { value: number; maxValue: number; onSeek: (time: number) => void }) {
	const [width, setWidth] = useState(0);
	const progress = maxValue > 0 ? Math.min(value / maxValue, 1) : 0;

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
			style={{ flex: 1, height: 32, justifyContent: 'center' }}
			onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
			onStartShouldSetResponder={() => maxValue > 0}
			onMoveShouldSetResponder={() => maxValue > 0}
			onResponderGrant={seekFromTouch}
			onResponderMove={seekFromTouch}
		>
			<View style={{ height: 4, borderRadius: 2, backgroundColor: TRACK_BG, overflow: 'hidden' }}>
				<View style={{ width: `${progress * 100}%`, height: '100%', borderRadius: 2, backgroundColor: ACCENT }} />
			</View>
			{width > 0 && (
				<View
					style={{
						position: 'absolute',
						left: progress * width - 6,
						width: 12,
						height: 12,
						borderRadius: 6,
						backgroundColor: ACCENT,
					}}
				/>
			)}
		</View>
	);
}

const AudioPlayer = ({
	src,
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
	const sound = useRef<Audio.Sound | null>(null);
	const [isPlaying, setIsPlaying] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [durationTime, setDurationTime] = useState(0);
	const [playbackSpeed, setPlaybackSpeed] = useState(1);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(false);
	const [retryCount, setRetryCount] = useState(0);

	const onStatus = useCallback((status: AVPlaybackStatus) => {
		if (!status.isLoaded) {
			if (status.error) setError(true);
			return;
		}
		setIsPlaying(status.isPlaying);
		setCurrentTime(status.positionMillis / 1000);
		if (status.durationMillis != null) setDurationTime(status.durationMillis / 1000);
		setLoading(status.isBuffering && !status.isPlaying);
		if (status.didJustFinish) setIsPlaying(false);
	}, []);

	useEffect(() => {
		let mounted = true;
		const load = async () => {
			await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
			try {
				const { sound: s } = await Audio.Sound.createAsync({ uri: src }, { progressUpdateIntervalMillis: 250 }, onStatus);
				if (!mounted) {
					void s.unloadAsync();
					return;
				}
				sound.current = s;
			} catch {
				if (mounted) setError(true);
			}
		};
		setError(false);
		setLoading(true);
		void load();
		return () => {
			mounted = false;
			void sound.current?.unloadAsync();
			sound.current = null;
		};
	}, [src, onStatus, retryCount]);

	const togglePlay = async () => {
		if (!sound.current) return;
		const status = await sound.current.getStatusAsync();
		if (!status.isLoaded) return;
		if (status.isPlaying) await sound.current.pauseAsync();
		else await sound.current.playAsync();
	};

	const seek = useCallback(
		async (time: number) => {
			await sound.current?.setPositionAsync(time * 1000);
		},
		[],
	);

	const cycleSpeed = async () => {
		const next = playbackSpeed >= maxPlaybackSpeed ? minPlaybackSpeed : Math.min(playbackSpeed + playbackSpeedStep, maxPlaybackSpeed);
		setPlaybackSpeed(next);
		await sound.current?.setRateAsync(next, true);
	};

	if (error) {
		return (
			<View style={wrapperStyle}>
				<Icon name='circle-exclamation' size='x20' color='danger' />
				<Text style={{ flex: 1, fontSize: 12, lineHeight: 16, color: TEXT_DEFAULT }}>{errorLabel}</Text>
				<Pressable
					onPress={() => setRetryCount((c) => c + 1)}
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
				onPress={() => void togglePlay()}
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

			<NativeSeekSlider value={currentTime} maxValue={durationTime} onSeek={(t) => void seek(t)} />

			<Text style={{ fontSize: 12, lineHeight: 16, color: loading ? TEXT_ANNOTATION : TEXT_SECONDARY, flexShrink: 0 }}>
				{durationTime ? `${formatMediaTime(currentTime)} / ${formatMediaTime(durationTime)}` : '-:-- / -:--'}
			</Text>

			<Pressable
				onPress={() => void cycleSpeed()}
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
