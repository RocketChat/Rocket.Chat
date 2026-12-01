import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { formatMediaTime } from '../../helpers/formatMediaTime';
import { Icon } from '../Icon';
import { Throbber } from '../Throbber';

// ponytail: light only; hardcoded rcx tokens until theme context is wired
const OVERLAY = 'rgba(47,52,61,0.5)';
const TRACK_DIM = 'rgba(255,255,255,0.3)';
const TRACK_BRIGHT = 'rgba(255,255,255,0.7)';
const SURFACE_TINT = '#f7f8fa';
const TEXT_DEFAULT = '#2f343d';
const BUTTON_SECONDARY = '#e4e7ea';
const PURE_WHITE = '#ffffff';
const BORDER_LIGHT = 'rgba(255,255,255,0.3)';

const CONTROLS_HIDE_DELAY = 2000;

export type VideoPlayerProps = {
	src: string;
	type?: string;
	headers?: Record<string, string>;
	maxPlaybackSpeed?: number;
	minPlaybackSpeed?: number;
	playbackSpeedStep?: number;
	playLabel?: string;
	pauseLabel?: string;
	muteLabel?: string;
	unmuteLabel?: string;
	loadingLabel?: string;
	videoPlaybackRangeLabel?: string;
	changePlaybackSpeedLabel?: string;
	errorLabel?: string;
	retryLabel?: string;
};

function SeekBar({ value, maxValue, onSeek }: { value: number; maxValue: number; onSeek: (time: number) => void }) {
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
			style={{ height: 16, marginHorizontal: 8, marginTop: 4, justifyContent: 'center' }}
			onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
			onStartShouldSetResponder={() => maxValue > 0}
			onMoveShouldSetResponder={() => maxValue > 0}
			onResponderGrant={seekFromTouch}
			onResponderMove={seekFromTouch}
		>
			<View style={{ height: 4, borderRadius: 2, backgroundColor: TRACK_DIM, overflow: 'hidden' }}>
				<View style={{ width: `${progress * 100}%`, height: '100%', borderRadius: 2, backgroundColor: TRACK_BRIGHT }} />
			</View>
		</View>
	);
}

function ProgressStrip({ progress }: { progress: number }) {
	return (
		<View style={{ height: 2, backgroundColor: TRACK_DIM, overflow: 'hidden' }}>
			<View style={{ width: `${progress}%`, height: '100%', backgroundColor: TRACK_BRIGHT }} />
		</View>
	);
}

const VideoPlayer = ({
	src,
	headers,
	maxPlaybackSpeed = 2,
	minPlaybackSpeed = 0.5,
	playbackSpeedStep = 0.25,
	playLabel = 'Play',
	pauseLabel = 'Pause',
	muteLabel = 'Mute',
	unmuteLabel = 'Unmute',
	loadingLabel = 'Loading',
	changePlaybackSpeedLabel = 'Change Playback Speed',
	errorLabel = "This video can't be played here",
	retryLabel = 'Retry',
}: VideoPlayerProps) => {
	const player = useVideoPlayer({ uri: src, headers }, (p) => {
		p.loop = false;
		p.muted = false;
		p.timeUpdateEventInterval = 0.25;
	});
	const { status } = useEvent(player, 'statusChange', { status: player.status });
	const { isPlaying: playing } = useEvent(player, 'playingChange', { isPlaying: player.playing });
	const { currentTime } = useEvent(player, 'timeUpdate', {
		currentTime: player.currentTime,
		currentLiveTimestamp: null,
		currentOffsetFromLive: null,
		bufferedPosition: player.bufferedPosition,
	});
	const [started, setStarted] = useState(false);
	const [playbackSpeed, setPlaybackSpeed] = useState(1);
	const [muted, setMuted] = useState(false);
	const [controlsVisible, setControlsVisible] = useState(true);

	const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

	const wakeControls = useCallback(() => {
		setControlsVisible(true);
		clearTimeout(hideTimer.current);
		hideTimer.current = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_DELAY);
	}, []);

	useEffect(() => () => clearTimeout(hideTimer.current), []);

	useEventListener(player, 'playToEnd', () => setStarted(false));

	const error = status === 'error';
	const loading = status === 'loading';
	const duration = player.duration > 0 ? player.duration : 0;

	const start = () => {
		setStarted(true);
		player.play();
		wakeControls();
	};

	const togglePlay = () => {
		if (status !== 'readyToPlay') return;
		if (player.playing) player.pause();
		else player.play();
		wakeControls();
	};

	const seek = useCallback(
		(time: number) => {
			player.currentTime = time;
		},
		[player],
	);

	const cycleSpeed = () => {
		const next = playbackSpeed >= maxPlaybackSpeed ? minPlaybackSpeed : Math.min(playbackSpeed + playbackSpeedStep, maxPlaybackSpeed);
		setPlaybackSpeed(next);
		player.playbackRate = next;
	};

	const toggleMute = () => {
		const next = !muted;
		setMuted(next);
		player.muted = next;
	};

	const progress = duration ? (currentTime / duration) * 100 : 0;
	const showControls = !playing || controlsVisible;

	return (
		<View style={{ position: 'relative', borderRadius: 4, overflow: 'hidden', backgroundColor: '#1f2329' }}>
			<Pressable
				onPress={() => {
					if (started && !error) {
						wakeControls();
						togglePlay();
					}
				}}
			>
				<VideoView player={player} style={{ width: '100%', aspectRatio: 16 / 9 }} contentFit='contain' nativeControls={false} />
			</Pressable>

			{error && (
				<View
					style={{
						...absoluteFill,
						alignItems: 'center',
						justifyContent: 'center',
						backgroundColor: SURFACE_TINT,
						gap: 8,
						padding: 24,
					}}
				>
					<Icon name='circle-exclamation' size='x24' color='danger' />
					<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', color: TEXT_DEFAULT, textAlign: 'center' }}>
						{errorLabel}
					</Text>
					<Pressable
						onPress={() => {
							setStarted(false);
							void player.replaceAsync({ uri: src, headers });
						}}
						style={{ paddingHorizontal: 12, paddingVertical: 4, borderRadius: 4, backgroundColor: BUTTON_SECONDARY }}
					>
						<Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '500', color: TEXT_DEFAULT }}>{retryLabel}</Text>
					</Pressable>
				</View>
			)}

			{loading && !error && (
				<View style={{ ...absoluteFill, alignItems: 'center', justifyContent: 'center' }}>
					<View style={{ width: 48, height: 48, borderRadius: 9999, backgroundColor: OVERLAY, alignItems: 'center', justifyContent: 'center' }}>
						<Throbber size='x8' inheritColor aria-label={loadingLabel} />
					</View>
				</View>
			)}

			{!started && !loading && !error && (
				<Pressable onPress={() => start()} style={{ ...absoluteFill, alignItems: 'center', justifyContent: 'center' }}>
					<View style={{ width: 48, height: 48, borderRadius: 9999, backgroundColor: OVERLAY, alignItems: 'center', justifyContent: 'center' }}>
						<Icon name='play-shape-filled' size='x24' color='pure-white' />
					</View>
					{duration > 0 && (
						<View style={{ position: 'absolute', right: 8, bottom: 8, paddingHorizontal: 4, borderRadius: 2, backgroundColor: OVERLAY }}>
							<Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '700', color: PURE_WHITE }}>{formatMediaTime(duration)}</Text>
						</View>
					)}
				</Pressable>
			)}

			{started && !error && !showControls && (
				<View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
					<ProgressStrip progress={progress} />
				</View>
			)}

			{started && !error && showControls && (
				<View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 4, paddingBottom: 4, backgroundColor: OVERLAY }}>
					<SeekBar value={currentTime} maxValue={duration} onSeek={seek} />
					<View style={{ flexDirection: 'row', alignItems: 'center' }}>
						<Pressable
							onPress={() => togglePlay()}
							accessibilityLabel={playing ? pauseLabel : playLabel}
							style={controlButton}
						>
							<Icon name={playing ? 'pause-shape-filled' : 'play-shape-filled'} size='x20' color='pure-white' />
						</Pressable>
						<Pressable
							onPress={() => toggleMute()}
							accessibilityLabel={muted ? unmuteLabel : muteLabel}
							style={controlButton}
						>
							<Icon name={muted ? 'volume-off' : 'volume'} size='x20' color='pure-white' />
						</Pressable>
						<Text style={{ flex: 1, paddingHorizontal: 4, fontSize: 12, lineHeight: 16, color: PURE_WHITE }}>
							{formatMediaTime(currentTime)} / {formatMediaTime(duration)}
						</Text>
						<Pressable
							onPress={() => cycleSpeed()}
							accessibilityLabel={changePlaybackSpeedLabel}
							style={{
								width: 40,
								height: 24,
								marginHorizontal: 4,
								borderWidth: 1,
								borderColor: BORDER_LIGHT,
								borderRadius: 4,
								alignItems: 'center',
								justifyContent: 'center',
							}}
						>
							<Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '700', color: PURE_WHITE }}>{playbackSpeed}x</Text>
						</Pressable>
					</View>
				</View>
			)}
		</View>
	);
};

const absoluteFill = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

const controlButton = {
	width: 32,
	height: 32,
	alignItems: 'center' as const,
	justifyContent: 'center' as const,
};

export default VideoPlayer;
