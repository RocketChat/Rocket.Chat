import type { IMessage } from '@rocket.chat/core-typings';
import { isFileImageAttachment } from '@rocket.chat/core-typings';
import { Box, Button, ButtonGroup } from '@rocket.chat/fuselage';
import { useUserDisplayName } from '@rocket.chat/ui-client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import FileGroupFileRow from './FileGroupFileRow';
import FileGroupMediaTile from './FileGroupMediaTile';
import FileGroupMosaic from './FileGroupMosaic';
import { FILE_ROW_LIMIT, MOSAIC_TILE_LIMIT, getFileGroupItems } from './getFileGroupItems';
import { getTileAspectRatio } from './getJustifiedRows';
import { useDownloadAttachments } from './hooks/useDownloadAttachments';
import { useCollapse } from '../../hooks/useCollapse';
import { useMessageListNormalizer } from '../../list/MessageListContext';
import Action from '../Action';
import { useLoadImage } from '../attachments/file/hooks/useLoadImage';
import Load from '../attachments/structure/image/Load';
import CollapsibleContent from '../collapsible/CollapsibleContent';

const FileGroupAttachments = ({ messages }: { messages: IMessage[] }) => {
	const { t } = useTranslation();
	const [{ _id: groupId, u: sender }] = messages;
	const senderName = useUserDisplayName(sender);
	const normalize = useMessageListNormalizer();
	const downloadAttachments = useDownloadAttachments();
	const [loadImages, setLoadImages] = useLoadImage();

	const { media, files } = useMemo(() => getFileGroupItems(messages.map((message) => normalize(message))), [messages, normalize]);
	const count = media.length + files.length;

	const [collapsed, toggleCollapsed] = useCollapse(
		[...media, ...files].some(({ attachment }) => attachment.collapsed),
		`${groupId}-file-group`,
	);
	const [folded, toggleFolded] = useCollapse(true, `${groupId}-file-group-folded`);

	const hiddenMedia = folded && media.length > MOSAIC_TILE_LIMIT ? media.length - (MOSAIC_TILE_LIMIT - 1) : 0;
	const visibleMedia = useMemo(() => (hiddenMedia ? media.slice(0, MOSAIC_TILE_LIMIT) : media), [hiddenMedia, media]);
	const aspectRatios = useMemo(() => visibleMedia.map(({ attachment }) => getTileAspectRatio(attachment)), [visibleMedia]);
	const hiddenFiles = folded ? Math.max(files.length - FILE_ROW_LIMIT, 0) : 0;
	const visibleFiles = files.slice(0, files.length - hiddenFiles);
	const canFold = media.length > MOSAIC_TILE_LIMIT || files.length > FILE_ROW_LIMIT;
	const lonelyImage = media.length === 1 && isFileImageAttachment(media[0].attachment);

	const downloadable = [...media, ...files].map(({ attachment }) => attachment).filter((attachment) => attachment.title_link_download);

	return (
		<Box role='group' aria-label={t('Files_from_user', { count, name: senderName })} id={`${groupId}-file-group`}>
			<Box display='flex' flexDirection='row' color='hint' fontScale='c1' alignItems='center' gap='x4'>
				<Box withTruncatedText>{t('Files_count', { count })}</Box>
				<ButtonGroup small>
					<CollapsibleContent collapsed={collapsed} onClick={toggleCollapsed} />
					{downloadable.length > 0 && (
						<Action icon='cloud-arrow-down' title={t('Download_all')} onClick={() => downloadAttachments(downloadable)} />
					)}
				</ButtonGroup>
			</Box>
			{!collapsed && (
				<Box display='flex' flexDirection='column' alignItems='flex-start' gap='x4'>
					{media.length > 0 && !loadImages && <Load load={setLoadImages} />}
					{media.length > 0 && loadImages && (
						<FileGroupMosaic aspectRatios={aspectRatios}>
							{visibleMedia.map((item, index) => (
								<FileGroupMediaTile
									key={`${item.message._id}-${item.attachmentIndex}`}
									item={item}
									overflow={index === visibleMedia.length - 1 ? hiddenMedia : 0}
									onShowMore={toggleFolded}
									showReactions={item.message._id !== groupId}
									natural={lonelyImage}
								/>
							))}
						</FileGroupMosaic>
					)}
					{visibleFiles.length > 0 && (
						<Box role='list' width='full'>
							{visibleFiles.map((item) => (
								<FileGroupFileRow key={`${item.message._id}-${item.attachmentIndex}`} item={item} />
							))}
						</Box>
					)}
					{canFold && (
						<Button size='small' variant='secondary' onClick={toggleFolded}>
							{folded ? t('Show_more_files', { count: hiddenMedia + hiddenFiles }) : t('Show_fewer')}
						</Button>
					)}
				</Box>
			)}
		</Box>
	);
};

export default FileGroupAttachments;
