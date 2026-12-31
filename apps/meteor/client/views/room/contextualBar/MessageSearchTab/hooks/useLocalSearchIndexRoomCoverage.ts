import type { E2EESearchIndex, E2EESearchRoomCoverage } from '@rocket.chat/ui-contexts';
import { useE2EESearchIndexVersion, useE2EESearchProgress } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

/** The coverage of the room in the local search index, read again after each index change and each crawler step. */
export const useLocalSearchIndexRoomCoverage = (
	index: E2EESearchIndex | undefined,
	rid: string,
	enabled: boolean,
): E2EESearchRoomCoverage | undefined => {
	const version = useE2EESearchIndexVersion();
	const progress = useE2EESearchProgress();
	const { data } = useQuery({
		queryKey: ['e2ee-search', 'room-coverage', rid, version, progress?.roomsDone, progress?.roomsSkipped, progress?.indexed],
		queryFn: async () => (index ? index.getRoomCoverage(rid) : { done: false as const, backfill: 'pending' as const }),
		enabled: enabled && !!index,
		placeholderData: (previous) => previous,
	});
	return enabled ? data : undefined;
};
