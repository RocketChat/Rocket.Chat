import { isFileImageAttachment, isFileVideoAttachment } from '@rocket.chat/core-typings';
import { Box, Icon, MessageFileGroupTile, Tag } from '@rocket.chat/fuselage';
import { useMediaUrl } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import { fileGroupItemScope } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';
import { getNaturalAspectRatio, getTileAspectRatio } from './getTileAspectRatio';
import { userAgentMIMETypeFallback } from '../../../../lib/utils/userAgentMIMETypeFallback';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';

export type FileGroupMediaTileProps = {
	item: FileGroupItem;
	overflow: number;
	onShowMore: () => void;
	showReactions: boolean;
	natural?: boolean;
};

const getReactionCount = (reactions: FileGroupItem['message']['reactions']): number =>
	Object.values(reactions ?? {}).reduce((count, { usernames }) => count + usernames.length, 0);

const FileGroupMediaTile = ({
	item: { message, attachment },
	overflow,
	onShowMore,
	showReactions,
	natural = false,
}: FileGroupMediaTileProps) => {
	const { t } = useTranslation();
	const getURL = useMediaUrl();
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	const reactionCount = showReactions ? getReactionCount(message.reactions) : 0;
	const naturalWidth = natural && isFileImageAttachment(attachment) ? attachment.image_dimensions?.width : undefined;
	const image = isFileImageAttachment(attachment) ? <img src={getURL(attachment.image_url)} alt='' loading='lazy' /> : null;

	return (
		<MessageFileGroupTile
			aspectRatio={natural ? getNaturalAspectRatio(attachment) : getTileAspectRatio(attachment)}
			naturalWidth={naturalWidth}
			highlighted={highlighted}
			overflowCount={overflow}
			badges={
				(!!attachment.description || reactionCount > 0) && (
					<>
						{!!attachment.description && (
							<Tag role='img' icon={<Icon name='info' size='x16' />} title={attachment.description} aria-label={attachment.description} />
						)}
						{reactionCount > 0 && (
							<Tag role='img' icon={<Icon name='emoji' size='x16' />} aria-label={t('Reactions_count', { count: reactionCount })}>
								{reactionCount}
							</Tag>
						)}
					</>
				)
			}
			className={fileGroupItemScope}
			data-mid={message._id}
		>
			{overflow > 0 && (
				<button type='button' aria-label={t('Show_more_files', { count: overflow })} onClick={onShowMore}>
					{image}
				</button>
			)}
			{overflow === 0 && isFileImageAttachment(attachment) && (
				<button type='button' className='gallery-item' data-id={attachment.fileId} aria-label={attachment.image_alt || attachment.title}>
					{image}
				</button>
			)}
			{overflow === 0 && isFileVideoAttachment(attachment) && (
				<Box is='video' controls preload='metadata' aria-label={attachment.title}>
					<source src={getURL(attachment.video_url)} type={userAgentMIMETypeFallback(attachment.video_type)} />
				</Box>
			)}
			{overflow === 0 && !selecting && <FileGroupItemToolbarHolder message={message} attachment={attachment} />}
		</MessageFileGroupTile>
	);
};

export default memo(FileGroupMediaTile);
