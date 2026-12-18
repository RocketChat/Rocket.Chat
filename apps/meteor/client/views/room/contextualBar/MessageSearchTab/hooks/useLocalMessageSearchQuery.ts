import type { E2EESearchIndex } from '@rocket.chat/ui-contexts';
import { useE2EESearchIndexVersion, useUser } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { MAX_LOCAL_SEARCH_LIMIT } from '../../../../../lib/e2eeSearch/searchLocalIndex';
import { useRoom } from '../../../contexts/RoomContext';

/** The list was full at the limit, so more hits may exist, and the hits are of this limit (no placeholder). */
export const canLoadMoreLocalHits = (query: { isSuccess: boolean; isPlaceholderData: boolean; data?: unknown[] }, limit: number): boolean =>
	query.isSuccess && !query.isPlaceholderData && (query.data?.length ?? 0) >= limit && limit < MAX_LOCAL_SEARCH_LIMIT;

export const useLocalMessageSearchQuery = ({
	index,
	searchText,
	limit,
}: {
	index: E2EESearchIndex | undefined;
	searchText: string;
	limit: number;
}) => {
	const room = useRoom();
	const user = useUser();
	const { t } = useTranslation();
	// The search runs again each time the index changes, so it finds the messages that the indexing adds while it is shown.
	const indexVersion = useE2EESearchIndexVersion();
	const indexId = index?.id;

	return useQuery({
		queryKey: [
			'rooms',
			room._id,
			'local-message-search',
			{ searchText, limit, uid: user?._id, utcOffset: user?.utcOffset, indexId, indexVersion },
		] as const,
		queryFn: ({ signal }) =>
			index
				? index.search({
						searchText,
						rid: room._id,
						limit,
						self: user ? { uid: user._id } : undefined,
						utcOffset: user?.utcOffset,
						signal,
					})
				: [],
		enabled: !!index,
		// The hits stay on screen while more of them load, but never the hits of another search, room or open of the index.
		placeholderData: (previous, previousQuery) =>
			previousQuery?.queryKey[1] === room._id &&
			previousQuery.queryKey[3].indexId === indexId &&
			previousQuery.queryKey[3].searchText === searchText
				? previous
				: undefined,
		// The results are decrypted text: keep them only while the panel shows them.
		gcTime: 0,
		meta: {
			errorToastMessage: t('Search_message_search_failed'),
		},
	});
};
