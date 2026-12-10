import { CardGroup, Text } from '@rocket.chat/fuselage';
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
import HomeHeadings from './layout/HomeHeadings';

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
				<HomeHeadings>
					<Text is='h2' fontScale='h1'>
						{t('Welcome_to_workspace', { Site_Name: workspaceName || 'Rocket.Chat' })}
					</Text>
					<Text is='h3' fontScale='h3'>
						{t('Some_ideas_to_get_you_started')}
					</Text>
				</HomeHeadings>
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
			</PageScrollableContent>
		</Page>
	);
};

export default DefaultHomePage;
