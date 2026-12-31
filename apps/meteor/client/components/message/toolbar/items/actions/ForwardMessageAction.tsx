import type { IRoom, IMessage } from '@rocket.chat/core-typings';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { getPermaLink } from '../../../../../lib/getPermaLink';
import ForwardMessageModal from '../../../../../views/room/modals/ForwardMessageModal';
import MessageToolbarItem from '../../MessageToolbarItem';
import { useUnavailableActionReason } from '../../useUnavailableActionReason';

export type ForwardMessageActionProps = {
	message: IMessage;
	room: IRoom;
};

const ForwardMessageAction = ({ message, room }: ForwardMessageActionProps) => {
	const setModal = useSetModal();
	const { t } = useTranslation();

	const unavailableReason = useUnavailableActionReason('forward', message, room);

	return (
		<MessageToolbarItem
			id='forward-message'
			icon='arrow-forward'
			title={unavailableReason ?? t('Forward_message')}
			disabled={!!unavailableReason}
			onClick={async () => {
				const permalink = await getPermaLink(message._id);
				setModal(
					<ForwardMessageModal
						message={message}
						permalink={permalink}
						onClose={() => {
							setModal(null);
						}}
					/>,
				);
			}}
		/>
	);
};

export default ForwardMessageAction;
