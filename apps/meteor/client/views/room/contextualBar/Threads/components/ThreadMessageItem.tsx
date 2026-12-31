import type { IMessage, IThreadMainMessage, IThreadMessage } from '@rocket.chat/core-typings';
import { Bubble, MessageDivider } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import ListRow from '../../../../../components/ListRow';
import SystemMessage from '../../../../../components/message/variants/SystemMessage';
import ThreadMessage from '../../../../../components/message/variants/ThreadMessage';
import { useFormatDate } from '../../../../../hooks/useFormatDate';
import { useRoomSubscription } from '../../../contexts/RoomContext';
import { isMessageNewDay } from '../../../MessageList/lib/isMessageNewDay';
import { useDateRef } from '../../../providers/DateListProvider';

type ThreadMessageProps = {
	message: IThreadMessage | IThreadMainMessage;
	files?: IMessage[];
	previous: IThreadMessage | IThreadMainMessage | undefined;
	sequential: boolean;
	shouldShowAsSequential: boolean;
	showUserAvatar: boolean;
	firstUnread: boolean;
	system: boolean;
};

export const ThreadMessageItem = ({
	message,
	files,
	previous,
	shouldShowAsSequential,
	showUserAvatar,
	firstUnread,
	system,
}: ThreadMessageProps) => {
	const { t } = useTranslation();
	const formatDate = useFormatDate();
	const ref = useDateRef();

	const newDay = isMessageNewDay(message, previous);

	const showDivider = newDay || firstUnread;

	const subscription = useRoomSubscription();
	const ignoredUser = Boolean(subscription?.ignored?.includes(message.u._id) || (message as { ignored?: boolean }).ignored);

	return (
		<>
			{showDivider && (
				<ListRow
					ref={ref}
					data-id={message.ts}
					{...(newDay && {
						'data-time': new Date(message.ts)
							.toISOString()
							.replaceAll(/[-T:.]/g, '')
							.substring(0, 8),
					})}
				>
					<MessageDivider unreadLabel={firstUnread ? t('Unread_Messages').toLowerCase() : undefined}>
						{newDay && (
							<Bubble small secondary>
								{formatDate(message.ts)}
							</Bubble>
						)}
					</MessageDivider>
				</ListRow>
			)}
			{system ? (
				<SystemMessage message={message} showUserAvatar={showUserAvatar} />
			) : (
				<ThreadMessage
					message={message}
					files={files}
					sequential={shouldShowAsSequential}
					unread={firstUnread}
					showUserAvatar={showUserAvatar}
					ignoredUser={ignoredUser}
				/>
			)}
		</>
	);
};
