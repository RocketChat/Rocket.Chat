import type { IMessage } from '@rocket.chat/core-typings';
import { Button } from '@rocket.chat/fuselage';
import { useUserId, useMethod, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { memo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import ImportantMessageReadInfo from './ImportantMessageReadInfo';

type ImportantMessageReadButtonProps = {
	message: IMessage;
};

const ImportantMessageReadButton = ({ message }: ImportantMessageReadButtonProps): ReactElement | null => {
	const userId = useUserId();
	const toggleImportantMessageRead = useMethod('toggleImportantMessageRead');
	const dispatchToastMessage = useToastMessageDispatch();
	const queryClient = useQueryClient();
	const { t } = useTranslation();

	const serverIsRead = message.importantReadBy?.includes(userId || '') ?? false;
	const [isRead, setIsRead] = useState(serverIsRead);
	const isAuthor = message.u?._id === userId;

	useEffect(() => {
		setIsRead(serverIsRead);
	}, [serverIsRead]);

	if (!message.isImportant || !userId) {
		return null;
	}

	const handleToggle = async () => {
		const newState = !isRead;
		setIsRead(newState);

		try {
			await toggleImportantMessageRead(message._id);

			await queryClient.refetchQueries({
				queryKey: ['important-message-readers', message._id],
				type: 'active',
			});
		} catch (error) {
			setIsRead(!newState);
			dispatchToastMessage({
				type: 'error',
				message: error,
			});
		}
	};

	return (
		<>
			{!isAuthor && (
				<Button
					size='small'
					icon='check'
					onClick={handleToggle}
					aria-pressed={isRead}
					data-important-message-button
					data-important-message-controls
				>
					{isRead ? t('Important_message_read') : t('Important_message_mark_as_read')}
				</Button>
			)}
			<ImportantMessageReadInfo message={message} />
		</>
	);
};

export default memo(ImportantMessageReadButton);
