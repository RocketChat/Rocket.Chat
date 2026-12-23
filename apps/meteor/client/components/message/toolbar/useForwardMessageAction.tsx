import { isE2EEMessage, type IRoom, type IMessage } from '@rocket.chat/core-typings';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { getPermaLink } from '../../../lib/getPermaLink';
import type { MessageActionConfig } from '../../../lib/MessageAction';
import ForwardMessageModal from '../../../views/room/modals/ForwardMessageModal';

export const useForwardMessageAction = (message: IMessage, { room }: { room: IRoom }): MessageActionConfig => {
	const setModal = useSetModal();
	const { t } = useTranslation();

	const encrypted = isE2EEMessage(message);
	const isABACEnabled = !!room.abacAttributes;

	const getTooltip = () => {
		if (encrypted) {
			return t('Action_not_available_encrypted_content', { action: t('Forward_message') });
		}
		if (isABACEnabled) {
			return t('Not_available_for_ABAC_enabled_rooms');
		}
	};

	return {
		id: 'forward-message',
		icon: 'arrow-forward',
		label: 'Forward_message',
		context: ['message', 'message-mobile', 'threads'],
		type: 'communication',
		tooltip: getTooltip(),
		disabled: encrypted || isABACEnabled,
		async action() {
			const permalink = await getPermaLink(message._id);
			setModal(<ForwardMessageModal message={message} permalink={permalink} onClose={() => setModal(null)} />);
		},
		order: -1,
		group: 'menu',
	};
};
