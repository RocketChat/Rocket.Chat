import { Throbber } from '@rocket.chat/fuselage';
import {
	ContextualbarClose,
	ContextualbarContent,
	ContextualbarDialog,
	ContextualbarEmptyContent,
	ContextualbarHeader,
	ContextualbarIcon,
	ContextualbarTitle,
} from '@rocket.chat/ui-client';
import { useRoomToolbox } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import ScheduledMessageRow from '../../../components/ScheduledMessages/ScheduledMessageRow';
import { useScheduledMessageActions } from '../../../components/ScheduledMessages/useScheduledMessageActions';
import { useRoomScheduledMessages } from '../../../hooks/useRoomScheduledMessages';
import { scheduledMessageEditing } from '../composer/messageBox/ScheduleMessage/useScheduledMessageEditing';
import { useChat } from '../contexts/ChatContext';
import { useRoom } from '../contexts/RoomContext';

const ScheduledMessagesTab = () => {
	const { t } = useTranslation();
	const { _id: rid } = useRoom();
	const { closeTab, openTab } = useRoomToolbox();
	const chat = useChat();
	const { data: scheduledMessages, isLoading } = useRoomScheduledMessages(rid, true);
	const { sendNow, confirmDelete, reschedule, isPending } = useScheduledMessageActions();

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				<ContextualbarIcon name='clock-send' />
				<ContextualbarTitle>{t('Scheduled_messages')}</ContextualbarTitle>
				<ContextualbarClose onClick={closeTab} />
			</ContextualbarHeader>
			<ContextualbarContent flush>
				{isLoading && <Throbber size='x12' />}
				{scheduledMessages?.length === 0 && <ContextualbarEmptyContent title={t('No_scheduled_messages')} />}
				{scheduledMessages?.map((scheduledMessage) => (
					<ScheduledMessageRow
						key={scheduledMessage._id}
						scheduledMessage={scheduledMessage}
						onSendNow={sendNow}
						onDelete={confirmDelete}
						onReschedule={reschedule}
						onEdit={async (scheduledMessageId, msg, tmid, files) => {
							await chat?.currentEditingMessage.cancel();
							await chat?.currentEditingMessage.stop();
							scheduledMessageEditing.start({ rid, tmid }, { scheduledMessageId, msg, files });
							if (tmid) {
								openTab('thread', tmid);
								return;
							}
							closeTab();
						}}
						disabled={isPending}
					/>
				))}
			</ContextualbarContent>
		</ContextualbarDialog>
	);
};

export default ScheduledMessagesTab;
