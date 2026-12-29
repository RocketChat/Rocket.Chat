import type { VideoAttachmentProps } from '@rocket.chat/core-typings';
import { Box, MessageBlock, MessageGenericPreview, VideoPlayer } from '@rocket.chat/fuselage';
import { useLocalStorage } from '@rocket.chat/fuselage-hooks';
import { useMediaUrl } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { userAgentMIMETypeFallback } from '../../../../../lib/utils/userAgentMIMETypeFallback';
import MarkdownText from '../../../../MarkdownText';
import MessageCollapsible from '../../../MessageCollapsible';
import MessageContentBody from '../../../MessageContentBody';
import { useReloadOnError } from './hooks/useReloadOnError';

const VideoAttachment = ({
	title,
	video_url: url,
	video_type: type,
	video_size: size,
	description,
	descriptionMd,
	title_link: link,
	title_link_download: hasDownload,
	collapsed,
}: VideoAttachmentProps) => {
	const { t } = useTranslation();
	const getURL = useMediaUrl();
	const src = useMemo(() => getURL(url), [getURL, url]);
	const { mediaRef } = useReloadOnError(src, 'video');
	const [customPlayer] = useLocalStorage('feature.customVideoPlayer', false);

	return (
		<>
			{descriptionMd ? <MessageContentBody md={descriptionMd} /> : <MarkdownText parseEmoji content={description} />}
			<MessageCollapsible title={title} hasDownload={hasDownload} link={getURL(link || url)} size={size} isCollapsed={collapsed}>
				<MessageBlock fixedWidth>
					<MessageGenericPreview>
						{customPlayer ? (
							<VideoPlayer
								ref={mediaRef}
								src={src}
								type={userAgentMIMETypeFallback(type)}
								playLabel={t('Play')}
								pauseLabel={t('Pause')}
								muteLabel={t('Mute')}
								unmuteLabel={t('Unmute')}
								volumeLabel={t('Volume')}
								loadingLabel={t('Loading')}
								videoPlaybackRangeLabel={t('Video_playback_position')}
								changePlaybackSpeedLabel={t('Playback_speed')}
								pictureInPictureLabel={t('Picture_in_picture')}
								fullScreenLabel={t('Full_Screen')}
								exitFullScreenLabel={t('Exit_fullscreen')}
								errorLabel={t('Video_cannot_be_played_here')}
								retryLabel={t('Retry')}
							/>
						) : (
							<Box is='video' controls preload='metadata' ref={mediaRef} position='relative' minHeight='x158' maxHeight='x368'>
								<source src={src} type={userAgentMIMETypeFallback(type)} />
							</Box>
						)}
					</MessageGenericPreview>
				</MessageBlock>
			</MessageCollapsible>
		</>
	);
};

export default VideoAttachment;
