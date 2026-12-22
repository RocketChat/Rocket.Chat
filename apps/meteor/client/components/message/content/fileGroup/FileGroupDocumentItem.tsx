import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { IconButton, MessageFileListItem, MessageGenericPreviewTitle, type MessageFileListItemProps } from '@rocket.chat/fuselage';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormatMemorySize } from '../../../../hooks/useFormatMemorySize';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import { useFileTitleProps } from '../attachments/file/hooks/useFileTitleProps';
import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import { fileGroupItemHighlighted, fileGroupItemScope } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';
import { useDownloadAttachments } from './hooks/useDownloadAttachments';

const SHEET_FORMATS = ['CSV', 'ODS', 'XLS', 'XLSX'];

const getDocumentIcon = ({ format }: FileAttachmentProps): Pick<MessageFileListItemProps, 'icon' | 'iconBackground'> => {
	if (format === 'PDF') {
		return { icon: 'file-pdf', iconBackground: 'danger' };
	}
	if (format && SHEET_FORMATS.includes(format)) {
		return { icon: 'file-sheets', iconBackground: 'success' };
	}
	return { icon: 'file-generic', iconBackground: 'info' };
};

export type FileGroupDocumentItemProps = {
	item: FileGroupItem;
};

const FileGroupDocumentItem = ({ item: { message, attachment } }: FileGroupDocumentItemProps) => {
	const { t } = useTranslation();
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	const formatSize = useFormatMemorySize();
	const downloadAttachments = useDownloadAttachments();
	const title = attachment.title ?? '';
	const titleProps = useFileTitleProps({
		title,
		link: attachment.title_link,
		hasDownload: attachment.title_link_download,
		size: attachment.size,
		format: attachment.format,
	});

	return (
		<div className={[fileGroupItemScope, highlighted && fileGroupItemHighlighted].filter(Boolean).join(' ')} data-mid={message._id}>
			<MessageFileListItem
				{...getDocumentIcon(attachment)}
				title={<MessageGenericPreviewTitle {...titleProps}>{title}</MessageGenericPreviewTitle>}
				subtitle={[attachment.format, attachment.size && formatSize(attachment.size)].filter(Boolean).join(' · ')}
				actions={
					attachment.title_link_download && (
						<IconButton
							size='small'
							icon='cloud-arrow-down'
							aria-label={`${t('Download')} ${title}`}
							onPress={() => downloadAttachments([attachment])}
						/>
					)
				}
			/>
			{!selecting && <FileGroupItemToolbarHolder message={message} attachment={attachment} />}
		</div>
	);
};

export default memo(FileGroupDocumentItem);
