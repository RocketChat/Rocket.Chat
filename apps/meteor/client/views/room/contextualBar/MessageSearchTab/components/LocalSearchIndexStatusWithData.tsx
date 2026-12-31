import type { E2EESearchIndex } from '@rocket.chat/ui-contexts';
import { useE2EESearchProgress } from '@rocket.chat/ui-contexts';

import { useLocalSearchIndexRoomCoverage } from '../hooks/useLocalSearchIndexRoomCoverage';
import LocalSearchIndexStatus from './LocalSearchIndexStatus';

export type LocalSearchIndexStatusWithDataProps = {
	index: E2EESearchIndex | undefined;
	rid: string;
};

/** The state of the local search index for the room, read from the index and its indexing progress. */
const LocalSearchIndexStatusWithData = ({ index, rid }: LocalSearchIndexStatusWithDataProps) => {
	const progress = useE2EESearchProgress();
	const coverage = useLocalSearchIndexRoomCoverage(index, rid, !!progress);

	return <LocalSearchIndexStatus progress={progress} coverage={coverage} />;
};

export default LocalSearchIndexStatusWithData;
