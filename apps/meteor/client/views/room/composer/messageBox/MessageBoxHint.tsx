import { MessageComposerHint } from '@rocket.chat/ui-composer';
import { memo } from 'react';
import { useTranslation, Trans } from 'react-i18next';

import { useRoom } from '../../contexts/RoomContext';
import { useE2EERoomStatus } from '../../hooks/useE2EERoomStatus';

export type MessageBoxHintProps = {
	isEditing?: boolean;
	e2eEnabled?: boolean;
	unencryptedMessagesAllowed?: boolean;
	isMobile?: boolean;
};

const MessageBoxHint = ({ isEditing, e2eEnabled, unencryptedMessagesAllowed, isMobile }: MessageBoxHintProps) => {
	const room = useRoom();
	const isReadOnly = room?.ro || false;
	const { t } = useTranslation();

	const { isKeyPending } = useE2EERoomStatus(room._id);

	const isUnencryptedHintVisible = e2eEnabled && unencryptedMessagesAllowed && isKeyPending && !isEditing && !isReadOnly;

	if (!isEditing && !isUnencryptedHintVisible && !isReadOnly) {
		return null;
	}

	const renderHintText = (): string => {
		if (isEditing) {
			return t('Editing_message');
		}
		if (isReadOnly) {
			return t('This_room_is_read_only');
		}
		if (isUnencryptedHintVisible) {
			return t('E2EE_Composer_Unencrypted_Message');
		}
		return '';
	};

	return (
		<MessageComposerHint
			icon={isEditing ? 'pencil' : undefined}
			helperText={isEditing && !isMobile ? <Trans i18nKey='Editing_message_hint' /> : undefined}
		>
			{renderHintText()}
		</MessageComposerHint>
	);
};

export default memo(MessageBoxHint);
