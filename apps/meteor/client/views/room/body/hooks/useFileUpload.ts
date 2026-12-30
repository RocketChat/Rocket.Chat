import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import type { Upload } from '../../../../lib/chats/Upload';
import { useChat } from '../../contexts/ChatContext';
import { useIsEditingMessage } from '../../hooks/useIsEditingMessage';

const emptyUploads: readonly Upload[] = [];

export const useFileUpload = () => {
	'use no memo';

	const chat = useChat();

	if (!chat) {
		throw new Error('No ChatContext provided');
	}

	const store = chat.uploads;
	const isEditing = useIsEditingMessage();

	// Uploads are put aside while a message is edited, and come back as they are once the edit ends.
	const storedUploads = useSyncExternalStore(store.subscribe, store.get);
	const uploads = isEditing ? emptyUploads : storedUploads;
	const storeIsProcessingUploads = useSyncExternalStore(store.subscribe, store.getProcessingUploads);
	const isProcessingUploads = !isEditing && storeIsProcessingUploads;

	useEffect(() => {
		store.attach();
		store.wipeFailedOnes();

		return () => store.detach();
	}, [chat.action, store]);

	const handleUploadFiles = useCallback(
		(files: readonly File[]): void => {
			chat.flows.uploadFiles({ files });
		},
		[chat],
	);

	const isUploading = uploads.length > 0 && uploads.some((upload) => !upload.url && !upload.error);

	return useMemo(
		() => ({
			uploadsStore: store,
			uploads,
			hasUploads: uploads.length > 0,
			isUploading,
			isProcessingUploads,
			handleUploadFiles,
		}),
		[store, uploads, isUploading, isProcessingUploads, handleUploadFiles],
	);
};
