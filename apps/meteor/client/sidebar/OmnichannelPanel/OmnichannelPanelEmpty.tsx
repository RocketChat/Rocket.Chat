import { ILivechatAgentStatus } from '@rocket.chat/core-typings';
import { Box, States, StatesAction, StatesActions, StatesIcon, StatesSubtitle, StatesTitle } from '@rocket.chat/fuselage';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useOmnichannelAgentAvailable } from '../../views/omnichannel/hooks/useOmnichannelAgentAvailable';

const OmnichannelPanelEmpty = () => {
	const { t } = useTranslation();
	const agentAvailable = useOmnichannelAgentAvailable();
	const changeAgentStatus = useEndpoint('POST', '/v1/livechat/agent.status');
	const dispatchToastMessage = useToastMessageDispatch();

	const turnOnAnswerChats = async () => {
		try {
			await changeAgentStatus({ status: ILivechatAgentStatus.AVAILABLE });
		} catch (error: unknown) {
			dispatchToastMessage({ type: 'error', message: error });
		}
	};

	return (
		<Box display='flex' height='100%' flexDirection='column' justifyContent='center'>
			{agentAvailable ? (
				<States>
					<StatesIcon name='headset' />
					<StatesTitle>{t('No_open_chats')}</StatesTitle>
					<StatesSubtitle>{t('No_open_chats_description')}</StatesSubtitle>
				</States>
			) : (
				<States>
					<StatesIcon name='message-disabled' />
					<StatesTitle>{t('Not_taking_chats')}</StatesTitle>
					<StatesSubtitle>{t('Not_taking_chats_description')}</StatesSubtitle>
					<StatesActions vertical>
						<StatesAction onClick={turnOnAnswerChats}>{t('Turn_on_answer_chats')}</StatesAction>
					</StatesActions>
				</States>
			)}
		</Box>
	);
};

export default OmnichannelPanelEmpty;
