import { usePermission } from '@rocket.chat/ui-contexts';

import NotAuthorizedPage from '../../notAuthorized/NotAuthorizedPage';
import AdminUsersPage from './AdminUsersPage';

const AdminUsersRoute = () => {
	const canViewUserAdministration = usePermission('view-user-administration');

	if (!canViewUserAdministration) {
		return <NotAuthorizedPage />;
	}

	return <AdminUsersPage />;
};

export default AdminUsersRoute;
