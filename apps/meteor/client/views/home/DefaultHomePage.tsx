import { Box, CardGroup } from '@rocket.chat/fuselage';
import { PageScrollableContent, Page } from '@rocket.chat/ui-client';
import { useAtLeastOnePermission, useSetting, useRole, usePermission } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import HomePageHeader from './HomePageHeader';
import AddUsersCard from './cards/AddUsersCard';
import CreateChannelsCard from './cards/CreateChannelsCard';
import CustomContentCard from './cards/CustomContentCard';
import DesktopAppsCard from './cards/DesktopAppsCard';
import DocumentationCard from './cards/DocumentationCard';
import JoinRoomsCard from './cards/JoinRoomsCard';
import MobileAppsCard from './cards/MobileAppsCard';
import HomeCardCell from './layout/HomeCardCell';

const CREATE_CHANNEL_PERMISSIONS = ['create-c', 'create-p'];

const DefaultHomePage = () => {
	const { t } = useTranslation();
	const canAddUsers = usePermission('view-user-administration');
	const isAdmin = useRole('admin');
	const canCreateChannel = useAtLeastOnePermission(CREATE_CHANNEL_PERMISSIONS);
	const workspaceName = useSetting('Site_Name');
	const isCustomContentBodyEmpty = useSetting('Layout_Home_Body', '') === '';
	const isCustomContentVisible = useSetting('Layout_Home_Custom_Block_Visible', false);

	return (
		<Page color='default' background='tint'>
			<HomePageHeader />
			<PageScrollableContent>
				<Box is='h2' fontScale='h1' marginBlock={20}>
					{t('Welcome_to_workspace', { Site_Name: workspaceName || 'Rocket.Chat' })}
				</Box>
				<Box is='h3' fontScale='h3' marginBlock={16}>
					{t('Some_ideas_to_get_you_started')}
				</Box>
				<Box marginInline='neg-x8'>
					<CardGroup wrap stretch>
						{canAddUsers && (
							<HomeCardCell>
								<AddUsersCard />
							</HomeCardCell>
						)}
						{canCreateChannel && (
							<HomeCardCell>
								<CreateChannelsCard />
							</HomeCardCell>
						)}
						<HomeCardCell>
							<JoinRoomsCard />
						</HomeCardCell>
						<HomeCardCell>
							<MobileAppsCard />
						</HomeCardCell>
						<HomeCardCell>
							<DesktopAppsCard />
						</HomeCardCell>
						<HomeCardCell>
							<DocumentationCard />
						</HomeCardCell>
						{(isAdmin || (isCustomContentVisible && !isCustomContentBodyEmpty)) && <CustomContentCard />}
					</CardGroup>
				</Box>
			</PageScrollableContent>
		</Page>
	);
};

export default DefaultHomePage;
