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
import FileGroupMediaTile from './FileGroupMediaTile';
import { FILE_ROW_LIMIT, getFileGroupItems } from './getFileGroupItems';
import { useDownloadAttachments } from './hooks/useDownloadAttachments';

const itemKey = ({ message, attachmentIndex }: { message: IMessage; attachmentIndex: number }) => `${message._id}-${attachmentIndex}`;

const FileGroupAttachments = ({ messages }: { messages: IMessage[] }) => {
	const { t } = useTranslation();
	const [{ _id: groupId, u: sender, mediaGroupType }] = messages;
	const senderName = useUserDisplayName(sender);
	const normalize = useMessageListNormalizer();
	const downloadAttachments = useDownloadAttachments();
	const [loadImages, setLoadImages] = useLoadImage();
	const { isMobile } = useLayout();

	const { images, players, documents } = useMemo(
		() =>
			getFileGroupItems(
				messages.map((message) => normalize(message)),
				mediaGroupType,
			),
		[messages, normalize, mediaGroupType],
	);
	const all = [...images, ...players, ...documents];
	const count = all.length;

	const [collapsed, toggleCollapsed] = useCollapse(
		all.some(({ attachment }) => attachment.collapsed),
		`${groupId}-file-group`,
	);
	const [folded, toggleFolded] = useCollapse(true, `${groupId}-file-group-folded`);

	const hiddenDocuments = folded ? Math.max(documents.length - FILE_ROW_LIMIT, 0) : 0;
	const visibleDocuments = documents.slice(0, documents.length - hiddenDocuments);
	const downloadable = all.map(({ attachment }) => attachment).filter((attachment) => attachment.title_link_download);

	return (
		<Stack
			direction='column'
			align='start'
			gap='x4'
			role='group'
			aria-label={t('Files_from_user', { count, name: senderName })}
			id={`${groupId}-file-group`}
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
