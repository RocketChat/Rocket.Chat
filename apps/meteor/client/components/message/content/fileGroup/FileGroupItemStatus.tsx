import type { IMessage } from '@rocket.chat/core-typings';
import { MessageStatusIndicatorItem, Stack } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { useShowStarred } from '../../list/MessageListContext';
import Reactions from '../Reactions';

export type FileGroupItemStatusProps = {
	message: IMessage;
	/** Names the file where the status is not right next to it. */
	name?: string;
};

/** What users did to one file of a group: its reactions, and whether it is pinned or starred. */
const FileGroupItemStatus = ({ message, name }: FileGroupItemStatusProps) => {
	const { t } = useTranslation();
	const starred = useShowStarred({ message });
	const hasReactions = Object.keys(message.reactions ?? {}).length > 0;

	if (!starred && !message.pinned && !hasReactions) {
		return null;
	}

	return (
		<Stack direction='row' align='center' gap='x4' role='group' aria-label={name}>
			{name && <span>{name}</span>}
			{message.pinned && <MessageStatusIndicatorItem name='pin' title={t('Message_has_been_pinned')} />}
			{starred && <MessageStatusIndicatorItem name='star-filled' title={t('Message_has_been_starred')} />}
			{hasReactions && <Reactions message={message} />}
		</Stack>
	);
};

export default FileGroupItemStatus;
