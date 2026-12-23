import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useRef } from 'react';

import Spinner from '../../helpers/Spinner.native';
import { Pressable, styled, Text, View } from '../../primitives';
import { iconCharacter } from '../../primitives/Icon/iconGlyph';

export type VideoPlayerProps = {
	src: string;
	playLabel?: string;
	pauseLabel?: string;
	fullScreenLabel?: string;
	loadingLabel?: string;
	errorLabel?: string;
};

const VideoPlayerFrame = styled(View, {
	aspectRatio: 16 / 9,
	width: '100%',
	borderRadius: 'medium',
	overflow: 'hidden',
	backgroundColor: '#000',
});

const VideoPlayerLayer = styled(View, {
	position: 'absolute',
	inset: 0,
	alignItems: 'center',
	justifyContent: 'center',
});

const VideoPlayerError = styled(Text, {
	fontSize: '0.75rem',
	lineHeight: '1rem',
	color: 'rcx-font-pure-white',
});

const VideoPlayerSpinner = styled(Text, { render: <Spinner />, color: 'rcx-button-font-on-primary' });

const ControlFrame = styled(View, {
	borderRadius: 'full',
	alignItems: 'center',
	justifyContent: 'center',
	backgroundColor: 'rgba(0, 0, 0, 0.6)',
	variants: {
		control: {
			play: { width: 48, height: 48 },
			fullScreen: { position: 'absolute', right: 8, bottom: 8, width: 32, height: 32 },
		},
	},
});

const ControlGlyph = styled(Text, {
	fontFamily: 'RocketChat',
	color: 'rcx-button-font-on-primary',
	variants: {
		control: { play: { fontSize: 24 }, fullScreen: { fontSize: 16 } },
	},
});

function VideoPlayer({
	src,
	playLabel = 'Play',
	pauseLabel = 'Pause',
	fullScreenLabel = 'Full screen',
	loadingLabel = 'Loading',
	errorLabel = 'Video could not be loaded',
}: VideoPlayerProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
	const player = useVideoPlayer(src);
	const viewRef = useRef<VideoView>(null);
	// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
	const { isPlaying } = useEvent(player, 'playingChange', {
		isPlaying: player.playing,
	});
	// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
	const { status } = useEvent(player, 'statusChange', {
		status: player.status,
	});

	return (
		<VideoPlayerFrame>
			<VideoView ref={viewRef} player={player} nativeControls={false} allowsFullscreen contentFit='contain' style={{ flex: 1 }} />
			<VideoPlayerLayer>
				{status === 'error' && <VideoPlayerError role='alert'>{errorLabel}</VideoPlayerError>}
				{status === 'loading' && <VideoPlayerSpinner aria-label={loadingLabel} />}
				{status !== 'error' && status !== 'loading' && (
					<Pressable
						press={{
							'role': 'button',
							'aria-label': isPlaying ? pauseLabel : playLabel,
							// oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
							'onPress': () => (isPlaying ? player.pause() : player.play()),
						}}
						frame
					>
						<ControlFrame control='play'>
							<ControlGlyph control='play'>{iconCharacter(isPlaying ? 'pause' : 'play')}</ControlGlyph>
						</ControlFrame>
					</Pressable>
				)}
			</VideoPlayerLayer>
			{status === 'readyToPlay' && (
				<Pressable
					press={{
						'role': 'button',
						'aria-label': fullScreenLabel,
						// oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
						'onPress': () => viewRef.current?.enterFullscreen(),
					}}
					frame
				>
					<ControlFrame control='fullScreen'>
						<ControlGlyph control='fullScreen'>{iconCharacter('arrow-expand')}</ControlGlyph>
					</ControlFrame>
				</Pressable>
			)}
		</VideoPlayerFrame>
	);
}

export default VideoPlayer;
