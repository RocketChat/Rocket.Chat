import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';
import { Callout, IconButton, Text } from '@rocket.chat/fuselage';
import { useFormatDateAndTime } from '@rocket.chat/ui-client';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { SearchIndexProgress } from '../../../../../lib/e2eeSearch/searchIndexScheduler';
import { useLocalSearchIndexProgress } from '../hooks/useLocalSearchIndexProgress';
import { useLocalSearchIndexRoomCoverage } from '../hooks/useLocalSearchIndexRoomCoverage';
import LocalSearchIndexNoteHeader from '../layout/LocalSearchIndexNoteHeader';
import LocalSearchIndexStatusPanel from '../layout/LocalSearchIndexStatusPanel';

// A stopped run (a full index) leaves rooms as incomplete as a running one: the user must not read the results as complete.
const hasRoomsLeft = (progress: SearchIndexProgress | undefined): progress is SearchIndexProgress =>
	!!progress && progress.status !== 'done' && progress.roomsDone < progress.rooms;

type LocalSearchIndexStatusProps = {
	backend: ISearchIndexBackend | undefined;
	rid: string;
};

/**
 * The state of the local search index for this room, above the local search results. It shows only its title until the
 * user expands it, as it stays above every search of the room.
 */
const LocalSearchIndexStatus = ({ backend, rid }: LocalSearchIndexStatusProps) => {
	const { t } = useTranslation();
	const formatDateAndTime = useFormatDateAndTime();
	const progress = useLocalSearchIndexProgress();
	const coverage = useLocalSearchIndexRoomCoverage(backend, rid, !!progress);
	const roomPending = hasRoomsLeft(progress) && coverage?.done === false;
	const roomIndexed = coverage?.done === true && coverage.limitedSince === undefined;
	const limitedSince = coverage?.done ? coverage.limitedSince : undefined;
	const [detailsShown, setDetailsShown] = useState(false);
	const detailsId = useId();

	if (!roomPending && !roomIndexed && limitedSince === undefined) return null;

	return (
		<LocalSearchIndexStatusPanel>
			{roomIndexed && (
				<Callout type='success' role='status' data-qa='local-search-room-indexed'>
					<LocalSearchIndexNoteHeader
						title={t('E2E_Local_Search_Room_Indexed_Title')}
						action={
							<IconButton
								icon={detailsShown ? 'chevron-up' : 'chevron-down'}
								size='mini'
								title={detailsShown ? t('Collapse') : t('Expand')}
								aria-expanded={detailsShown}
								aria-controls={detailsId}
								onClick={() => setDetailsShown((shown) => !shown)}
							/>
						}
					/>
					{detailsShown && (
						<Text is='p' id={detailsId}>
							{t('E2E_Local_Search_Room_Indexed_Description')}
						</Text>
					)}
				</Callout>
			)}
			{limitedSince !== undefined && (
				<Text role='status' fontScale='c1' color='hint' data-qa='local-search-index-limited'>
					{t('E2E_Local_Search_Room_Indexed_Limited_Since', { date: formatDateAndTime(limitedSince) })}
				</Text>
			)}
			{roomPending && (
				<Text role='status' fontScale='c1' color='hint' data-qa='local-search-index-progress'>
					{coverage.since === undefined
						? t('E2E_Local_Search_Room_Not_Indexed_Yet')
						: t('E2E_Local_Search_Room_Indexed_Since', { date: formatDateAndTime(coverage.since) })}
				</Text>
			)}
		</LocalSearchIndexStatusPanel>
	);
};

export default LocalSearchIndexStatus;
