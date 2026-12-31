import type { IRoom, IMessage } from '@rocket.chat/core-typings';
import { useSetModal } from '@rocket.chat/ui-contexts';

import { getPermaLink } from '../../../lib/getPermaLink';
import type { MessageActionConfig } from '../../../lib/MessageAction';
import ForwardMessageModal from '../../../views/room/modals/ForwardMessageModal';
import { useUnavailableActionReason } from './useUnavailableActionReason';

export const useForwardMessageAction = (message: IMessage, { room }: { room: IRoom }): MessageActionConfig => {
	const setModal = useSetModal();
	const unavailableReason = useUnavailableActionReason('forward', message, room);

	return {
		id: 'forward-message',
		icon: 'arrow-forward',
		label: 'Forward_message',
		context: ['message', 'message-mobile', 'threads'],
		type: 'communication',
		tooltip: unavailableReason,
		disabled: !!unavailableReason,
		async action() {
			const permalink = await getPermaLink(message._id);
			setModal(<ForwardMessageModal message={message} permalink={permalink} onClose={() => setModal(null)} />);
		},
		order: -1,
		group: 'menu',
	};
};
