import type { IMessage } from '@rocket.chat/core-typings';
import { Button, LinkButton, MessageFileList, MessageMediaMeta, MessageMediaMosaic, Stack } from '@rocket.chat/fuselage';
import { useUserDisplayName } from '@rocket.chat/ui-client';
import { useLayout } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useCollapse } from '../../hooks/useCollapse';
import { useMessageListNormalizer } from '../../list/MessageListContext';
import { useLoadImage } from '../attachments/file/hooks/useLoadImage';
import Load from '../attachments/structure/image/Load';
import CollapsibleContent from '../collapsible/CollapsibleContent';
import FileGroupDocumentItem from './FileGroupDocumentItem';
import FileGroupFileRow from './FileGroupFileRow';
import FileGroupItemStatus from './FileGroupItemStatus';
import FileGroupMediaTile from './FileGroupMediaTile';
import { getFileGroupId } from './getFileGroupId';
import { FILE_ROW_LIMIT, getFileGroupItems } from './getFileGroupItems';
import { useDownloadAttachments } from './hooks/useDownloadAttachments';
import { useRevealHighlightedItem } from './hooks/useRevealHighlightedItem';

const itemKey = ({ message, attachmentIndex }: { message: IMessage; attachmentIndex: number }) => `${message._id}-${attachmentIndex}`;

export type FileGroupAttachmentsProps = {
	/** The main message of the group. */
	message: IMessage;
	files: IMessage[];
};

const FileGroupAttachments = ({ message: { _id: groupId, u: sender, mediaGroupType }, files }: FileGroupAttachmentsProps) => {
	const { t } = useTranslation();
	const senderName = useUserDisplayName(sender);
	const normalize = useMessageListNormalizer();
	const downloadAttachments = useDownloadAttachments();
	const [loadImages, setLoadImages] = useLoadImage();
	const { isMobile } = useLayout();

	const { images, players, documents } = useMemo(
		() =>
			getFileGroupItems(
				files.map((file) => normalize(file)),
				mediaGroupType,
			),
		[files, normalize, mediaGroupType],
	);
	const all = [...images, ...players, ...documents];
	const count = all.length;

	const [collapsed, toggleCollapsed] = useCollapse(
		all.some(({ attachment }) => attachment.collapsed),
		getFileGroupId(groupId),
	);
	const [folded, toggleFolded] = useCollapse(true, `${groupId}-file-group-folded`);

	const hiddenDocuments = folded ? Math.max(documents.length - FILE_ROW_LIMIT, 0) : 0;
	const visibleDocuments = documents.slice(0, documents.length - hiddenDocuments);
	const downloadable = all.map(({ attachment }) => attachment).filter((attachment) => attachment.title_link_download);

	useRevealHighlightedItem({
		images,
		hiddenDocuments: documents.slice(visibleDocuments.length),
		collapsed,
		toggleCollapsed,
		toggleFolded,
	});

	return (
		<Stack
			direction='column'
			align='start'
			gap='x4'
			role='group'
			aria-label={t('Files_from_user', { count, name: senderName })}
			id={getFileGroupId(groupId)}
		>
			{!collapsed && (
				<>
					{images.length > 0 && !loadImages && <Load load={setLoadImages} />}
					{images.length > 0 && loadImages && (
						<MessageMediaMosaic
							variant={isMobile ? 'compact' : 'desktop'}
							aria-label={t('Images_count', { count: images.length })}
							overflowLabel={(alt, hidden) => t('Name_and_count_more', { name: alt, count: hidden })}
						>
							{images.map((item) => (
								<FileGroupMediaTile key={itemKey(item)} item={item} />
							))}
						</MessageMediaMosaic>
					)}
					{images.map((item) => (
						<FileGroupItemStatus key={itemKey(item)} message={item.message} name={item.attachment.title} />
					))}
					{players.map((item) => (
						<FileGroupFileRow key={itemKey(item)} item={item} />
					))}
					{visibleDocuments.length > 0 && (
						<MessageFileList>
							{visibleDocuments.map((item) => (
								<FileGroupDocumentItem key={itemKey(item)} item={item} />
							))}
						</MessageFileList>
					)}
					{documents.length > FILE_ROW_LIMIT && (
						<Button size='small' variant='secondary' onClick={toggleFolded}>
							{folded ? t('Show_more_files', { count: hiddenDocuments }) : t('Show_fewer')}
						</Button>
					)}
				</>
			)}
			<MessageMediaMeta
				icon={count === images.length ? 'image' : undefined}
				action={downloadable.length > 0 && <LinkButton onPress={() => downloadAttachments(downloadable)}>{t('Download_all')}</LinkButton>}
			>
				{t('Files_count', { count })}
				<CollapsibleContent collapsed={collapsed} onClick={toggleCollapsed} />
			</MessageMediaMeta>
		</Stack>
	);
};

export default FileGroupAttachments;
