import { isFileImageAttachment, isFileVideoAttachment } from '@rocket.chat/core-typings';
import { Box } from '@rocket.chat/fuselage';
import { useAttachmentDimensions, useMediaUrl } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import FileGroupItemFrame from './FileGroupItemFrame';
import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import FileGroupTileBadge from './FileGroupTileBadge';
import FileGroupTileBadges from './FileGroupTileBadges';
import FileGroupTileOverflow from './FileGroupTileOverflow';
import type { FileGroupItem } from './getFileGroupItems';
import { getNaturalAspectRatio, getTileAspectRatio } from './getJustifiedRows';
import { userAgentMIMETypeFallback } from '../../../../lib/utils/userAgentMIMETypeFallback';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import { getDimensions } from '../attachments/structure/image/getDimensions';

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
	const limits = useAttachmentDimensions();
	const naturalWidth =
		natural && isFileImageAttachment(attachment) && attachment.image_dimensions
			? getDimensions(attachment.image_dimensions.width, attachment.image_dimensions.height, limits).width
			: undefined;
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	const reactionCount = showReactions ? getReactionCount(message.reactions) : 0;

	return (
		<FileGroupItemFrame
			variant='tile'
			aspectRatio={natural ? getNaturalAspectRatio(attachment) : getTileAspectRatio(attachment)}
			maxWidth={naturalWidth}
			highlighted={highlighted}
			data-mid={message._id}
		>
			{isFileImageAttachment(attachment) && (
				<button type='button' className='gallery-item' data-id={attachment.fileId} aria-label={attachment.image_alt || attachment.title}>
					<img src={getURL(attachment.image_url)} alt='' loading='lazy' />
				</button>
			)}
			{isFileVideoAttachment(attachment) && (
				<Box is='video' controls preload='metadata' aria-label={attachment.title}>
					<source src={getURL(attachment.video_url)} type={userAgentMIMETypeFallback(attachment.video_type)} />
				</Box>
			)}
			{overflow > 0 && <FileGroupTileOverflow count={overflow} onClick={onShowMore} />}
			{overflow === 0 && (!!attachment.description || reactionCount > 0) && (
				<FileGroupTileBadges>
					{!!attachment.description && <FileGroupTileBadge icon='info' label={attachment.description} />}
					{reactionCount > 0 && (
						<FileGroupTileBadge icon='emoji' label={t('Reactions_count', { count: reactionCount })} count={reactionCount} />
					)}
				</FileGroupTileBadges>
			)}
			{overflow === 0 && !selecting && <FileGroupItemToolbarHolder message={message} attachment={attachment} />}
		</FileGroupItemFrame>
	);
};

export default memo(FileGroupMediaTile);
