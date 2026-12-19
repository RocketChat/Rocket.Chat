import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { IconButton, MessageFileListItem, type MessageFileListItemProps } from '@rocket.chat/fuselage';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import { fileGroupItemHighlighted, fileGroupItemScope } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';
import { useDownloadAttachments } from './hooks/useDownloadAttachments';
import { useFormatMemorySize } from '../../../../hooks/useFormatMemorySize';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';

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

	return (
		<div className={[fileGroupItemScope, highlighted && fileGroupItemHighlighted].filter(Boolean).join(' ')} data-mid={message._id}>
			<MessageFileListItem
				{...getDocumentIcon(attachment)}
				title={title}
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
