import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { isFileImageAttachment } from '@rocket.chat/core-typings';
import {
	IconButton,
	MessageFileListItem,
	MessageGenericPreviewTitle,
	type MessageFileListItemProps,
	type MessageGenericPreviewTitleProps,
} from '@rocket.chat/fuselage';
import { useMediaUrl } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { getFileExtension } from '../../../../../lib/utils/getFileExtension';
import { useFormatMemorySize } from '../../../../hooks/useFormatMemorySize';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import { useFileTitleProps } from '../attachments/file/hooks/useFileTitleProps';
import FileGroupItemStatus from './FileGroupItemStatus';
import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import { fileGroupItemHighlighted, fileGroupItemScope } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';
import { useDownloadAttachments } from './hooks/useDownloadAttachments';
import { useOpenGroupImage } from './hooks/useOpenGroupImage';

const SHEET_FORMATS = ['CSV', 'ODS', 'XLS', 'XLSX'];

const getDocumentIcon = (attachment: FileAttachmentProps): Pick<MessageFileListItemProps, 'icon' | 'iconBackground'> => {
	if (isFileImageAttachment(attachment)) {
		return { icon: 'image', iconBackground: 'info' };
	}
	const { format } = attachment;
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

const FileGroupDocumentItem = ({ item }: FileGroupDocumentItemProps) => {
	const { message, attachment } = item;
	const { t } = useTranslation();
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	const formatSize = useFormatMemorySize();
	const downloadAttachments = useDownloadAttachments();
	const getURL = useMediaUrl();
	const openImage = useOpenGroupImage(item);
	const title = attachment.title ?? '';
	const image = isFileImageAttachment(attachment) ? attachment : undefined;
	const size = image ? image.image_size : attachment.size;
	const format = image ? getFileExtension(title) : attachment.format;
	const fileTitleProps = useFileTitleProps({
		title,
		link: attachment.title_link,
		hasDownload: attachment.title_link_download,
		size,
		format,
	});
	const titleProps: Partial<MessageGenericPreviewTitleProps> = image
		? {
				externalUrl: getURL(image.image_url),
				onClick: (event) => {
					event.preventDefault();
					openImage();
				},
			}
		: fileTitleProps;

	return (
		<div className={[fileGroupItemScope, highlighted && fileGroupItemHighlighted].filter(Boolean).join(' ')} data-mid={message._id}>
			<MessageFileListItem
				{...getDocumentIcon(attachment)}
				title={<MessageGenericPreviewTitle {...titleProps}>{title}</MessageGenericPreviewTitle>}
				subtitle={[format, size && formatSize(size), attachment.description].filter(Boolean).join(' · ')}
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
			<FileGroupItemStatus message={message} />
			{!selecting && <FileGroupItemToolbarHolder message={message} attachment={attachment} />}
		</div>
	);
};

export default memo(FileGroupDocumentItem);
