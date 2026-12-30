import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import type { RefObject } from 'react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useChat } from '../../../../contexts/ChatContext';
import { useFileInput } from './useFileInput';

const fileInputProps = { type: 'file', multiple: true };

export const useFileUploadAction = (disabled: boolean, messageComposerRef: RefObject<HTMLElement | null>): GenericMenuItemProps => {
	const { t } = useTranslation();
	const fileUploadEnabled = useSetting('FileUpload_Enabled', true);
	const fileInputRef = useFileInput(messageComposerRef, fileInputProps);
	const chat = useChat();

	useEffect(() => {
		const resetFileInput = () => {
			if (!fileInputRef?.current) {
				return;
			}

			fileInputRef.current.value = '';
		};

		const handleUploadChange = async () => {
			const selectedFiles = Array.from(fileInputRef?.current?.files ?? []);
			const { getMimeType } = await import('../../../../../../../lib/mimeTypes');
			const filesToUpload = selectedFiles.map((file) => {
				Object.defineProperty(file, 'type', {
					value: getMimeType(file.type, file.name),
				});
				return file;
			});
			chat?.flows.uploadFiles({ files: filesToUpload, resetFileInput });
		};

		const input = fileInputRef.current;
		input?.addEventListener('change', handleUploadChange);
		return () => input?.removeEventListener('change', handleUploadChange);
	}, [chat, fileInputRef]);

	const handleUpload = () => {
		fileInputRef?.current?.click();
	};

	return {
		id: 'file-upload',
		content: t('Upload_file'),
		icon: 'clip',
		onClick: handleUpload,
		disabled: !fileUploadEnabled || disabled,
	};
};
