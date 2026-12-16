import { usePermission } from '@rocket.chat/ui-contexts';

import NotAuthorizedPage from '../../../notAuthorized/NotAuthorizedPage';
import ChannelsTable from './ChannelsTable';

const ChannelsTab = () => {
	const canViewPublicRooms = usePermission('view-c-room');

	if (canViewPublicRooms) {
		return <ChannelsTable />;
	}

	return <NotAuthorizedPage />;
};

export default ChannelsTab;
