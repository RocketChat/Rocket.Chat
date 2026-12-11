import { IconButton, SidepanelHeader, SidepanelHeaderActions, SidepanelHeaderTitle } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import OmnichannelPanelEmpty from './OmnichannelPanelEmpty';
import { useOmnichannelLivechatToggle } from '../../navbar/NavBarOmnichannelGroup/hooks/useOmnichannelLivechatToggle';
import { useOmnichannelQueueAction } from '../../navbar/NavBarOmnichannelGroup/hooks/useOmnichannelQueueAction';
import SidebarRoomList from '../RoomList';

const omnichannelCategories = ['Incoming_Livechats', 'Open_Livechats', 'On_Hold_Chats'];

const OmnichannelPanel = () => {
	const { t } = useTranslation();
	const queue = useOmnichannelQueueAction();
	const livechatToggle = useOmnichannelLivechatToggle();

	return (
		<>
			<SidepanelHeader>
				<SidepanelHeaderTitle role='heading' aria-level={2}>
					{t('Omnichannel')}
				</SidepanelHeaderTitle>
				<SidepanelHeaderActions>
					{queue.isEnabled && (
						<IconButton
							icon={queue.icon}
							size='small'
							title={queue.title}
							pressed={queue.isPressed}
							aria-current={queue.isPressed ? 'page' : undefined}
							onClick={queue.handleGoToQueue}
						/>
					)}
					<IconButton
						id='omnichannel-status-toggle'
						icon={livechatToggle.icon}
						size='small'
						variant={livechatToggle.isSuccess ? 'success' : undefined}
						title={livechatToggle.title}
						onClick={livechatToggle.handleAvailableStatusChange}
					/>
				</SidepanelHeaderActions>
			</SidepanelHeader>
			<SidebarRoomList categories={omnichannelCategories} empty={<OmnichannelPanelEmpty />} />
		</>
	);
};

export default OmnichannelPanel;
