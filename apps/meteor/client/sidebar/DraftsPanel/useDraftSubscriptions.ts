import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useUserSubscriptions } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';

import { useSortQueryOptions } from '../../hooks/useSortQueryOptions';
import { getSubscriptionDraft } from '../../lib/utils/getSubscriptionDraft';

const query = { open: { $ne: false } };

/** The open rooms holding an unfinished message, in the room list's sort order. */
export const useDraftSubscriptions = (): SubscriptionWithRoom[] => {
	const subscriptions = useUserSubscriptions(query, useSortQueryOptions());

	return useMemo(
		() => subscriptions.filter((subscription) => !subscription.archived && getSubscriptionDraft(subscription)),
		[subscriptions],
	);
};
