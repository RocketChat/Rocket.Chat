import type { IRoom } from '@rocket.chat/core-typings';
import { useQuery } from '@tanstack/react-query';

import { scheduledMessagesQueryKeys } from '../lib/queryKeys';
import { useExperimentalEndpoint } from './useExperimentalEndpoint';

export const useRoomScheduledMessages = (rid: IRoom['_id'], enabled: boolean) => {
	const listScheduledMessages = useExperimentalEndpoint('GET', '/experimental/scheduledMessages.list');

	return useQuery({
		queryKey: scheduledMessagesQueryKeys.all,
		queryFn: async () => (await listScheduledMessages()).scheduledMessages,
		select: (items) => items.filter((item) => item.rid === rid),
		enabled,
	});
};
