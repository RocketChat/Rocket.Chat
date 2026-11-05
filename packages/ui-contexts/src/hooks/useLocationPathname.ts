import { useContext, useSyncExternalStore } from 'react';

import { RouterContext } from '../RouterContext.js';

export const useLocationPathname = () => {
	const { getLocationPathname, subscribeToRouteChange } = useContext(RouterContext);
	return useSyncExternalStore(subscribeToRouteChange, getLocationPathname);
};
