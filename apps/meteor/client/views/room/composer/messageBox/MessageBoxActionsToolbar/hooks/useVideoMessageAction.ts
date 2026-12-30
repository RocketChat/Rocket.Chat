import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo } from 'react';

import { VideoRecorder } from '../../../../../../lib/videoRecorder';
import { useMediaActionTitle } from '../../hooks/useMediaActionTitle';
import { useMediaPermissions } from '../../hooks/useMediaPermissions';
import type { Recording } from '../../Recording';

export const useVideoMessageAction = (
	disabled: boolean,
	recording: Recording,
	onRecordingChange: (recording: Recording) => void,
): GenericMenuItemProps => {
	const isFileUploadEnabled = useSetting('FileUpload_Enabled', true);
	const isVideoRecorderEnabled = useSetting('Message_VideoRecorderEnabled', true);
	const fileUploadMediaTypeBlackList = useSetting('FileUpload_MediaTypeBlackList', 'image/svg+xml');
	const fileUploadMediaTypeWhiteList = useSetting('FileUpload_MediaTypeWhiteList', '');
	const [isPermissionDenied] = useMediaPermissions('camera');

	const isAllowed = useMemo(
		() =>
			Boolean(
				!isPermissionDenied &&
				navigator.mediaDevices &&
				window.MediaRecorder &&
				isFileUploadEnabled &&
				isVideoRecorderEnabled &&
				!fileUploadMediaTypeBlackList?.match(/video\/webm|video\/\*/i) &&
				(!fileUploadMediaTypeWhiteList || fileUploadMediaTypeWhiteList.match(/video\/webm|video\/\*/i)) &&
				Boolean(VideoRecorder.getSupportedMimeTypes()),
			),
		[fileUploadMediaTypeBlackList, fileUploadMediaTypeWhiteList, isFileUploadEnabled, isPermissionDenied, isVideoRecorderEnabled],
	);

	const getMediaActionTitle = useMediaActionTitle('video', isPermissionDenied, isFileUploadEnabled, isVideoRecorderEnabled, isAllowed);

	const handleOpenVideoMessage = () => onRecordingChange('video');

	useEffect(() => {
		if (isPermissionDenied && recording === 'video') {
			onRecordingChange(undefined);
		}
	}, [isPermissionDenied, onRecordingChange, recording]);

	return {
		id: 'video-message',
		content: getMediaActionTitle,
		icon: 'video-message',
		disabled: !isAllowed || Boolean(disabled),
		onClick: handleOpenVideoMessage,
	};
};
