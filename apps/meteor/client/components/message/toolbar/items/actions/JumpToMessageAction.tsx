import type { IMessage } from '@rocket.chat/core-typings';
import { useTranslation } from 'react-i18next';

import { useJumpToMessage } from '../../../../../hooks/useJumpToMessage';
import MessageToolbarItem from '../../MessageToolbarItem';

export type JumpToMessageActionProps = {
	id: 'jump-to-message' | 'jump-to-pin-message' | 'jump-to-star-message';
	message: IMessage;
};

const JumpToMessageAction = ({ id, message }: JumpToMessageActionProps) => {
	const { t } = useTranslation();
	const jumpToMessage = useJumpToMessage();

	return (
		<MessageToolbarItem
			id={id}
			icon='jump'
			title={t('Jump_to_message')}
			onClick={() => {
				jumpToMessage(message._id);
			}}
		/>
	);
};

export default JumpToMessageAction;
