import { IconButton } from '@rocket.chat/fuselage';
import { useButtonPattern } from '@rocket.chat/fuselage-hooks';
import { MessageComposerFile, MessageComposerFileError, MessageComposerFileLoader } from '@rocket.chat/ui-composer';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getMimeType } from '../../../../../lib/mimeTypes';
import { getFileExtension } from '../../../../../lib/utils/getFileExtension';
import { usePreventPropagation } from '../../../../hooks/usePreventPropagation';
import { getRestoredUploadUrl } from '../../../../lib/chats/getRestoredUploadUrl';
import { isUploadInFlight } from '../../../../lib/chats/Upload';
import { formatBytes } from '../../../../lib/utils/formatBytes';
import { useChat } from '../../contexts/ChatContext';
import FileUploadModal from '../../modals/FileUploadModal';
import type { MessageComposerFileItemProps } from './MessageComposerFileItem';

const MessageComposerGenericFile = ({
	upload,
	onRemove,
	onEdit,
	onCancel,
	shouldPreview,
	previewUrl,
	disabled,
	...props
}: MessageComposerFileItemProps) => {
	const { t } = useTranslation();
	const chat = useChat();
	const [isActive, setIsActive] = useState(false);
	const setModal = useSetModal();

	const fileSize = formatBytes(upload.file.size, 2);
	const fileExtension = getMimeType(upload.file.type, upload.file.name);
	const isLoading = isUploadInFlight(upload);

	const handleOpenFilePreview = () => {
		if (isLoading || upload.error) {
			return;
		}

		setModal(
			<FileUploadModal
				onSubmit={(name, altText) => {
					onEdit(upload.id, name, altText);
					setModal(null);
					chat?.composer?.focus();
				}}
				fileName={upload.file.name}
				fileAltText={upload.altText}
				file={upload.file}
				previewUrl={getRestoredUploadUrl(upload)}
				onClose={() => setModal(null)}
			/>,
		);
	};

	const dismissAction = isLoading ? () => onCancel(upload.id) : () => onRemove(upload.id);
	const handleDismiss = usePreventPropagation(dismissAction);
	const buttonProps = useButtonPattern(handleDismiss);

	const actionIcon =
		isLoading && !isActive ? (
			<MessageComposerFileLoader />
		) : (
			<IconButton {...buttonProps} aria-label={isLoading ? t('Cancel') : t('Remove')} size='mini' icon='cross' />
		);

	if (upload.error) {
		return (
			<MessageComposerFileError
				fileTitle={upload.file.name}
				fileFormat={getFileExtension(upload.file.name)}
				error={upload.error}
				actionIcon={actionIcon}
				onClick={handleOpenFilePreview}
			/>
		);
	}

	return (
		<MessageComposerFile
			aria-label={upload.file.name}
			onClick={handleOpenFilePreview}
			onPointerLeave={() => setIsActive(false)}
			onPointerEnter={() => setIsActive(true)}
			onFocus={() => setIsActive(true)}
			onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setIsActive(false)}
			fileTitle={upload.file.name}
			fileSubtitle={`${fileSize} - ${fileExtension}`}
			previewUrl={shouldPreview ? previewUrl : undefined}
			alt={upload.altText}
			fileFormat={getFileExtension(upload.file.name)}
			showPreview={shouldPreview}
			actionIcon={actionIcon}
			aria-busy={isLoading}
			disabled={disabled}
			{...props}
		/>
	);
};

export default MessageComposerGenericFile;
