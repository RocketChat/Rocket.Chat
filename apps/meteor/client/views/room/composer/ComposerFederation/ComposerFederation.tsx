import { useHasLicenseModule } from '@rocket.chat/ui-client';
import { MessageFooterCallout, MessageFooterCalloutAction, MessageFooterCalloutContent } from '@rocket.chat/ui-composer';
import { useTranslation } from 'react-i18next';

import { useIsFederationEnabled } from '../../../../hooks/useIsFederationEnabled';
import { useMatrixSendWait } from '../../../../lib/chats/matrixSendWait';
import { useChat } from '../../contexts/ChatContext';
import { useRoom } from '../../contexts/RoomContext';
import type { ComposerMessageProps } from '../ComposerMessage';
import ComposerMessage from '../ComposerMessage';
import ComposerFederationDisabled from './ComposerFederationDisabled';
import ComposerFederationInvalidVersion from './ComposerFederationInvalidVersion';
import ComposerFederationJoinRoomDisabled from './ComposerFederationJoinRoomDisabled';
import MatrixComposerNotice from './MatrixComposerNotice';

export type ComposerFederationProps = ComposerMessageProps & {
	blocked?: boolean;
};

const ComposerFederation = ({ children, blocked, ...props }: ComposerFederationProps) => {
	const { t } = useTranslation();
	const chat = useChat();
	const room = useRoom();
	const cancel = useMatrixSendWait(chat);
	const federationEnabled = useIsFederationEnabled();
	const { data: federationModuleEnabled = false } = useHasLicenseModule('federation');

	if (blocked) {
		return <ComposerFederationInvalidVersion />;
	}

	if (!federationEnabled) {
		return <ComposerFederationDisabled />;
	}

	if (!federationModuleEnabled) {
		return <ComposerFederationJoinRoomDisabled />;
	}

	return (
		<>
			{children}
			{cancel && (
				<MessageFooterCallout role='status'>
					<MessageFooterCalloutContent>{t('Federation_Matrix_Send_waiting')}</MessageFooterCalloutContent>
					<MessageFooterCalloutAction onClick={cancel}>{t('Cancel')}</MessageFooterCalloutAction>
				</MessageFooterCallout>
			)}
			{chat && room.federated && (room.t === 'd' || room.t === 'p') ? (
				<MatrixComposerNotice key={room._id} room={room} chat={chat}>
					{(sendState) => <ComposerMessage {...props} sendState={cancel ? 'paused' : sendState} />}
				</MatrixComposerNotice>
			) : (
				<ComposerMessage {...props} />
			)}
		</>
	);
};

export default ComposerFederation;
