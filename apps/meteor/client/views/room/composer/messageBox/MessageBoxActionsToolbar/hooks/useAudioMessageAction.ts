import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo } from 'react';

import { AudioRecorder } from '../../../../../../lib/AudioRecorder';
import { useMediaActionTitle } from '../../hooks/useMediaActionTitle';
import { useMediaPermissions } from '../../hooks/useMediaPermissions';
import type { Recording } from '../../Recording';

const audioRecorder = new AudioRecorder();

export const useAudioMessageAction = (
	disabled: boolean,
	recording: Recording,
	onRecordingChange: (recording: Recording) => void,
): GenericMenuItemProps => {
	const isFileUploadEnabled = useSetting('FileUpload_Enabled', true);
	const isAudioRecorderEnabled = useSetting('Message_AudioRecorderEnabled', true);
	const fileUploadMediaTypeBlackList = useSetting('FileUpload_MediaTypeBlackList', '');
	const fileUploadMediaTypeWhiteList = useSetting('FileUpload_MediaTypeWhiteList', '');
	const [isPermissionDenied] = useMediaPermissions('microphone');

	const isAllowed = useMemo(
		() =>
			Boolean(
				audioRecorder.isSupported() &&
				!isPermissionDenied &&
				isFileUploadEnabled &&
				isAudioRecorderEnabled &&
				!fileUploadMediaTypeBlackList?.match(/audio\/mp3|audio\/\*/i) &&
				(!fileUploadMediaTypeWhiteList || fileUploadMediaTypeWhiteList.match(/audio\/mp3|audio\/\*/i)),
			),
		[fileUploadMediaTypeBlackList, fileUploadMediaTypeWhiteList, isAudioRecorderEnabled, isFileUploadEnabled, isPermissionDenied],
	);

	const getMediaActionTitle = useMediaActionTitle('audio', isPermissionDenied, isFileUploadEnabled, isAudioRecorderEnabled, isAllowed);

	useEffect(() => {
		if (isPermissionDenied && recording === 'audio') {
			onRecordingChange(undefined);
		}
	}, [isPermissionDenied, onRecordingChange, recording]);

	const handleRecordButtonClick = () => onRecordingChange('audio');

	return {
		id: 'audio-message',
		content: getMediaActionTitle,
		icon: 'mic',
		disabled: !isAllowed || Boolean(disabled),
		onClick: handleRecordButtonClick,
	};
};
