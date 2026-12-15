import { usePermission } from '@rocket.chat/ui-contexts';

import NotAuthorizedPage from '../../../notAuthorized/NotAuthorizedPage';
import TeamsTable from './TeamsTable';

const TeamsTab = () => {
	const canViewPublicRooms = usePermission('view-c-room');

	if (canViewPublicRooms) {
		return <TeamsTable />;
	}

	return <NotAuthorizedPage />;
};

export default TeamsTab;
