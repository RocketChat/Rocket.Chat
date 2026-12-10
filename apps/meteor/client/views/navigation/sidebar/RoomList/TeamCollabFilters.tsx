import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import RoomListFiltersItem from './RoomListFiltersItem';
import RoomListFilterGroup from './layout/RoomListFilterGroup';
import { sidePanelFiltersConfig } from '../../contexts/RoomsNavigationContext';

const TeamCollabFilters = () => {
	const { t } = useTranslation();
	const isDiscussionEnabled = useSetting('Discussion_enabled');

	return (
		<RoomListFilterGroup aria-label={t('Team_collaboration_filters')}>
			<RoomListFiltersItem group='all' icon={sidePanelFiltersConfig.all.icon} />
			<RoomListFiltersItem group='favorites' icon={sidePanelFiltersConfig.favorites.icon} />
			{isDiscussionEnabled && <RoomListFiltersItem group='discussions' icon={sidePanelFiltersConfig.discussions.icon} />}
			<RoomListFiltersItem group='drafts' icon={sidePanelFiltersConfig.drafts.icon} />
		</RoomListFilterGroup>
	);
};

export default TeamCollabFilters;
