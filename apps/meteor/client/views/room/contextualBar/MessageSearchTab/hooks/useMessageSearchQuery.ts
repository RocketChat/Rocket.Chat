import { useMethod, useUserId } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useRoom } from '../../../contexts/RoomContext';

export const useMessageSearchQuery = ({
	searchText,
	limit,
	globalSearch,
	enabled = true,
	keepOtherSearchResults = true,
}: {
	searchText: string;
	limit: number;
	globalSearch: boolean;
	enabled?: boolean;
	/** Shows the results of the previous search text while the new one loads. */
	keepOtherSearchResults?: boolean;
}) => {
	const uid = useUserId();
	const room = useRoom();

	const { t } = useTranslation();

	const searchMessages = useMethod('rocketchatSearch.search');
	return useQuery({
		queryKey: ['rooms', room._id, 'message-search', { uid, rid: room._id, searchText, limit, globalSearch }] as const,

		queryFn: async () => {
			const result = await searchMessages(searchText, { uid, rid: room._id }, { limit, searchAll: globalSearch });
			return result.message?.docs ?? [];
		},
		enabled,
		placeholderData: (previous, previousQuery) =>
			keepOtherSearchResults || previousQuery?.queryKey[3].searchText === searchText ? previous : undefined,
		meta: {
			errorToastMessage: t('Search_message_search_failed'),
		},
	});
};
