import { useContext, useSyncExternalStore } from 'react';

import { RouterContext } from '../RouterContext';

export const useLocationPathname = () => {
	const { getLocationPathname, subscribeToRouteChange } = useContext(RouterContext);
	return useSyncExternalStore(subscribeToRouteChange, getLocationPathname);
};
