import type { AudioAttachmentProps } from '@rocket.chat/core-typings';
import { AudioPlayerControls, Box } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useMediaUrl } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo, useState } from 'react';

import { useAudioPlayerLabels } from '../../../../../hooks/useAudioPlayerLabels';
import { isLocalFileUrl } from '../../../../../lib/utils/isLocalFileUrl';
import { useMediaPlayer } from '../../../../../providers/MediaPlayerProvider';
import type { PersistentAudioTrack } from '../../../../../providers/MediaPlayerProvider';
import MarkdownText from '../../../../MarkdownText';
import MessageCollapsible from '../../../MessageCollapsible';
import MessageContentBody from '../../../MessageContentBody';
import { useAudioWaveform } from './hooks/useAudioWaveform';

/** Extra context about the message that owns this audio, used by the shared player. */
export type AudioAttachmentSource = {
	rid?: string;
	mid?: string;
	username?: string;
	name?: string;
};

type AudioAttachmentComponentProps = AudioAttachmentProps & {
	source?: AudioAttachmentSource;
};

const AudioAttachment = ({
	title,
	audio_url: url,
	audio_type: type,
	audio_size: size,
	description,
	descriptionMd,
	title_link: link,
	title_link_download: hasDownload,
	collapsed,
	source,
}: AudioAttachmentComponentProps) => {
	const audioPlayerLabels = useAudioPlayerLabels();
	const getURL = useMediaUrl();
	const src = useMemo(() => getURL(url), [getURL, url]);

	const {
		play,
		toggle,
		seek,
		close,
		cyclePlaybackRate,
		retry,
		activeTrackId,
		playing,
		currentTime,
		duration,
		playbackRate,
		loading,
		error,
	} = useMediaPlayer();

	const track = useMemo<PersistentAudioTrack>(
		() => ({
			id: `${source?.mid ?? ''}:${url}`,
			url: src,
			mediaType: type,
			title: title || url,
			size,
			rid: source?.rid,
			mid: source?.mid,
			username: source?.username,
			name: source?.name,
		}),
		[source?.mid, source?.rid, source?.username, source?.name, url, src, type, title, size],
	);

	const active = activeTrackId === track.id;
	const closeActive = useStableCallback(() => {
		if (active) close();
	});
	// The URL of a local file ends with the message that opened it.
	useEffect(() => (isLocalFileUrl(src) ? closeActive : undefined), [src, closeActive]);
	const [previewDuration, setPreviewDuration] = useState(0);
	const waveform = useAudioWaveform(src, size);
	const [inactiveSeek, setInactiveSeek] = useState<{ trackId: string; time: number }>();
	const inactiveSeekTime = inactiveSeek?.trackId === track.id ? inactiveSeek.time : 0;

	const handleTogglePlay = () => {
		if (active) {
			toggle();
			return;
		}
		play(track, inactiveSeekTime);
		setInactiveSeek(undefined);
	};

	return (
		<>
			{descriptionMd ? <MessageContentBody md={descriptionMd} /> : <MarkdownText parseEmoji content={description} />}
			<MessageCollapsible title={title} hasDownload={hasDownload} link={getURL(link || url)} size={size} isCollapsed={collapsed}>
				<Box
					borderWidth='default'
					borderStyle='solid'
					borderColor='extra-light'
					backgroundColor='tint'
					padding={8}
					borderRadius='medium'
					width='100%'
					maxWidth='x368'
				>
					<AudioPlayerControls
						{...audioPlayerLabels}
						isPlaying={active && playing}
						currentTime={active ? currentTime : inactiveSeekTime}
						durationTime={active && duration ? duration : previewDuration}
						playbackSpeed={playbackRate}
						waveform={waveform}
						loading={active && loading}
						error={active && error}
						onRetry={retry}
						onTogglePlay={handleTogglePlay}
						onSeek={(time) => (active ? seek(time) : setInactiveSeek({ trackId: track.id, time }))}
						onChangePlaybackSpeed={cyclePlaybackRate}
					/>
					{/* Loads only metadata so the controls show the length before this track becomes the shared player's active one. */}
					<audio
						hidden
						preload='metadata'
						src={src}
						onLoadedMetadata={(e) => setPreviewDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
					>
						<track kind='captions' />
					</audio>
				</Box>
			</MessageCollapsible>
		</>
	);
};

export default AudioAttachment;
