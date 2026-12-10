import { usePermission } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import RoomListFiltersItem from './RoomListFiltersItem';
import RoomListFilterGroup from './layout/RoomListFilterGroup';
import { sidePanelFiltersConfig } from '../../contexts/RoomsNavigationContext';

const OmnichannelFilters = () => {
	const { t } = useTranslation();
	const hasAccess = usePermission('view-l-room');
	const canViewOmnichannelQueue = usePermission('view-livechat-queue');

	if (!hasAccess) {
		return null;
	}

	return (
		<RoomListFilterGroup aria-label={t('Omnichannel_filters')}>
			<RoomListFiltersItem group='inProgress' icon={sidePanelFiltersConfig.inProgress.icon} />
			{canViewOmnichannelQueue && <RoomListFiltersItem group='queue' icon={sidePanelFiltersConfig.queue.icon} />}
			<RoomListFiltersItem group='onHold' icon={sidePanelFiltersConfig.onHold.icon} />
		</RoomListFilterGroup>
	);
};

export default OmnichannelFilters;
