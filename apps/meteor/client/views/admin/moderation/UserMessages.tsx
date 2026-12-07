import { Callout } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { ContextualbarFooter, ContextualbarSkeletonContent, GenericError, GenericNoResults } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import MessageContextFooter from './MessageContextFooter';
import ContextMessage from './helpers/ContextMessage';
import ReportedMessages from './layout/ReportedMessages';

const UserMessages = ({ userId, onRedirect }: { userId: string; onRedirect: (mid: string) => void }) => {
	const { t } = useTranslation();
	const getUserMessages = useEndpoint('GET', '/v1/moderation.user.reportedMessages');

	const {
		data: report,
		refetch: reloadUserMessages,
		isPending,
		isError,
	} = useQuery({
		queryKey: ['moderation', 'msgReports', 'fetchDetails', { userId }],
		queryFn: async () => {
			const messages = await getUserMessages({ userId });
			return messages;
		},
		meta: {
			apiErrorToastMessage: true,
		},
	});

	const handleChange = useStableCallback(() => {
		reloadUserMessages();
	});

	if (isPending) {
		return <ContextualbarSkeletonContent />;
	}

	if (isError) {
		return <GenericError icon='warning' buttonAction={handleChange} />;
	}

	const hasMessages = report.messages.length > 0;

	return (
		<>
			<ReportedMessages
				notices={
					(hasMessages || !report.user) && (
						<>
							{hasMessages && (
								<Callout title={t('Moderation_Duplicate_messages')} type='warning' icon='warning'>
									{t('Moderation_Duplicate_messages_warning')}
								</Callout>
							)}
							{!report.user && (
								<Callout type='warning' icon='warning'>
									{t('Moderation_User_deleted_warning')}
								</Callout>
							)}
						</>
					)
				}
			>
				{hasMessages ? (
					report.messages.map((message) => (
						<ContextMessage
							key={message._id}
							message={message.message}
							room={message.room}
							onRedirect={onRedirect}
							onChange={handleChange}
							deleted={!report.user}
						/>
					))
				) : (
					<GenericNoResults title={t('No_message_reports')} icon='message' />
				)}
			</ReportedMessages>
			{hasMessages && (
				<ContextualbarFooter>
					<MessageContextFooter userId={userId} deleted={!report.user} />
				</ContextualbarFooter>
			)}
		</>
	);
};

export default UserMessages;
