import { useEndpoint, useUserId } from '@rocket.chat/ui-contexts';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { mapMessageFromApi } from '../../../../../lib/utils/mapMessageFromApi';
import { useRoom } from '../../../contexts/RoomContext';

export const useMessageSearchQuery = ({
	searchText,
	pageSize,
	globalSearch,
	enabled = true,
	keepOtherSearchResults = true,
}: {
	searchText: string;
	pageSize: number;
	globalSearch: boolean;
	enabled?: boolean;
	/** Shows the results of the previous search text while the new one loads. */
	keepOtherSearchResults?: boolean;
}) => {
	const uid = useUserId();
	const room = useRoom();

	const { t } = useTranslation();

	const searchMessages = useEndpoint('GET', '/v1/chat.search');
	return useInfiniteQuery({
		queryKey: ['rooms', room._id, 'message-search', { uid, rid: room._id, searchText, pageSize, globalSearch }] as const,
		queryFn: async ({ pageParam: offset }) => {
			if (!searchText.trim()) {
				return [];
			}
			const { messages } = await searchMessages({ ...(!globalSearch && { roomId: room._id }), searchText, offset, count: pageSize });
			return messages.map((message) => mapMessageFromApi(message));
		},
		initialPageParam: 0,
		getNextPageParam: (lastPage, _pages, lastOffset) => (lastPage.length < pageSize ? undefined : lastOffset + pageSize),
		// An offset page shifts when a matching message arrives between loads, so a message can come twice.
		select: ({ pages }) => [...new Map(pages.flat().map((message) => [message._id, message])).values()],
		enabled,
		gcTime: 0,
		placeholderData: (previous, previousQuery) =>
			keepOtherSearchResults || previousQuery?.queryKey[3].searchText === searchText ? previous : undefined,
		meta: {
			errorToastMessage: t('Search_message_search_failed'),
		},
	});
};
