import { useContext, useMemo, useSyncExternalStore } from 'react';

import type { SubscriptionWithRoom } from '../types/SubscriptionWithRoom';
import type { FindOptions, SubscriptionQuery } from '../UserContext';
import { UserContext } from '../UserContext';

export const useUserSubscriptions = (query: SubscriptionQuery, options?: FindOptions): SubscriptionWithRoom[] => {
	const { querySubscriptions } = useContext(UserContext);
	const [subscribe, getSnapshot] = useMemo(() => querySubscriptions(query, options), [querySubscriptions, query, options]);
	return useSyncExternalStore(subscribe, getSnapshot);
};
