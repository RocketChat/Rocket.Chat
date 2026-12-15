import { Navigate, useOutlet } from 'react-router-dom';

import { useAuth } from '../../hooks/useAuth';
import routes from '../../Routes/Routes';

export const HomeLayout = () => {
	const { user } = useAuth();
	const outlet = useOutlet();

	if (user) {
		return <Navigate to={`${routes.home}`} replace />;
	}

	return <>{outlet}</>;
};
