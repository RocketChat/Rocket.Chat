import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Pressable as NativePressable } from 'react-native';

import { formatMediaTime } from '../../helpers/formatMediaTime';
import Spinner from '../../helpers/Spinner.native';
import { Pressable, styled, Text, View } from '../../primitives';
import { iconCharacter } from '../../primitives/Icon/iconGlyph';

export type AudioPlayerProps = {
	src: string;
	headers?: Record<string, string>;
};

type LayoutEvent = { nativeEvent: { layout: { width: number } } };
type PressEvent = { nativeEvent: { locationX: number } };

const LOAD_TIMEOUT_MS = 15000;

const AudioPlayerFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	gap: 8,
	padding: 8,
	borderWidth: 1,
	borderColor: 'rcx-stroke-extra-light',
	borderRadius: 'medium',
	backgroundColor: 'rcx-surface-light',
});

const PlayButtonFrame = styled(View, {
	width: 32,
	height: 32,
	borderRadius: 'full',
	alignItems: 'center',
	justifyContent: 'center',
	variants: {
		look: {
			ready: { backgroundColor: 'rcx-button-background-primary-default' },
			waiting: { backgroundColor: 'rcx-button-background-primary-disabled' },
		},
	},
});

const PlayButtonGlyph = styled(Text, {
	fontFamily: 'RocketChat',
	fontSize: 16,
	color: 'rcx-button-font-on-primary',
});

const PlayButtonSpinner = styled(Text, { render: <Spinner />, color: 'rcx-button-font-on-primary' });

const ErrorText = styled(Text, {
	flex: 1,
	fontSize: '0.75rem',
	lineHeight: '1rem',
	color: 'rcx-font-danger',
});

const SeekFrame = styled(View, {
	flex: 1,
	height: 24,
	justifyContent: 'center',
});

const SeekTrack = styled(View, {
	height: 4,
	borderRadius: 2,
	backgroundColor: 'rcx-stroke-light',
	overflow: 'hidden',
});

const SeekFill = styled(View, {
	height: 4,
	backgroundColor: 'rcx-button-background-primary-default',
});

const TimeText = styled(Text, {
	fontSize: '0.75rem',
	lineHeight: '1rem',
	color: 'rcx-font-hint',
});

function AudioPlayer({ src, headers }: AudioPlayerProps) {
	const source = headers ? { uri: src, headers } : src;
	// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
	const player = useAudioPlayer(source);
	// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
	const status = useAudioPlayerStatus(player);
	const [width, setWidth] = useState(0);
	const [timedOut, setTimedOut] = useState(false);

	// expo-audio reports no load error in its status, so a source that never loads is the failure signal
	useEffect(() => {
		setTimedOut(false);
		const timer = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS);
		return () => clearTimeout(timer);
	}, [src]);

	const failed = timedOut && !status.isLoaded;
	const loading = !status.isLoaded && !failed;
	const ratio = status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;

	const toggle = () => {
		if (status.playing) {
			// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
			player.pause();
			return;
		}
		if (status.didJustFinish) {
			// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
			player.seekTo(0);
		}
		// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
		player.play();
	};

	return (
		<AudioPlayerFrame>
			<Pressable
				press={{ 'role': 'button', 'aria-label': status.playing ? 'Pause' : 'Play', 'disabled': !status.isLoaded, 'onPress': toggle }}
				frame
			>
				<PlayButtonFrame look={status.isLoaded ? 'ready' : 'waiting'}>
					{loading ? <PlayButtonSpinner /> : <PlayButtonGlyph>{iconCharacter(status.playing ? 'pause' : 'play')}</PlayButtonGlyph>}
				</PlayButtonFrame>
			</Pressable>
			{failed ? (
				<ErrorText role='alert'>Audio could not be loaded</ErrorText>
			) : (
				<>
					<SeekFrame
						render={
							// React Native's own, because seeking needs the position of the press
							<NativePressable
								role='progressbar'
								aria-valuenow={Math.round(ratio * 100)}
								aria-valuemin={0}
								aria-valuemax={100}
								disabled={!status.isLoaded}
								onLayout={(event: LayoutEvent) => setWidth(event.nativeEvent.layout.width)}
								// oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
								onPress={(event: PressEvent) => width > 0 && player.seekTo((event.nativeEvent.locationX / width) * status.duration)}
							/>
						}
					>
						<SeekTrack>
							<SeekFill width={`${ratio * 100}%`} />
						</SeekTrack>
					</SeekFrame>
					<TimeText>
						{formatMediaTime(status.currentTime)} / {formatMediaTime(status.duration)}
					</TimeText>
				</>
			)}
		</AudioPlayerFrame>
	);
}

export default AudioPlayer;
