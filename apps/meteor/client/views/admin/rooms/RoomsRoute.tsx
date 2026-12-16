import { usePermission } from '@rocket.chat/ui-contexts';

import NotAuthorizedPage from '../../notAuthorized/NotAuthorizedPage';
import RoomsPage from './RoomsPage';

const RoomsRoute = () => {
	const canViewRoomAdministration = usePermission('view-room-administration');

	if (!canViewRoomAdministration) {
		return <NotAuthorizedPage />;
	}

	return <RoomsPage />;
};

export default RoomsRoute;
