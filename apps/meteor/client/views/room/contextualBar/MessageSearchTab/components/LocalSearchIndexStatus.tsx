import { Callout, Tag, Text } from '@rocket.chat/fuselage';
import { useFormatDateAndTime } from '@rocket.chat/ui-client';
import type { E2EESearchProgress, E2EESearchRoomCoverage } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import LocalSearchIndexStatusPanel from '../layout/LocalSearchIndexStatusPanel';

// A stopped run (a full index) or a finished run with skipped rooms leaves rooms incomplete: the user must not read the results as complete.
const hasRoomsLeft = (progress: E2EESearchProgress | undefined): progress is E2EESearchProgress =>
	!!progress && progress.roomsDone < progress.rooms;

export type LocalSearchIndexStatusProps = {
	progress: E2EESearchProgress | undefined;
	coverage: E2EESearchRoomCoverage | undefined;
};

/**
 * The state of the local search index for this room, above the local search results.
 */
const LocalSearchIndexStatus = ({ progress, coverage }: LocalSearchIndexStatusProps) => {
	const { t } = useTranslation();
	const formatDateAndTime = useFormatDateAndTime();
	const roomPending = hasRoomsLeft(progress) && coverage?.done === false;
	const roomIndexed = coverage?.done === true && coverage.limitedSince === undefined;
	const limitedSince = coverage?.done ? coverage.limitedSince : undefined;

	if (!roomPending && !roomIndexed && limitedSince === undefined) return null;

	return (
		<LocalSearchIndexStatusPanel>
			{roomIndexed && (
				<Callout
					type='success'
					role='status'
					data-qa='local-search-room-indexed'
					title={
						<>
							{t('E2E_Local_Search_Room_Indexed_Title')} <Tag variant='featured'>{t('Experimental')}</Tag>
						</>
					}
				>
					{t('E2E_Local_Search_Room_Indexed_Description')}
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
						: t(progress.status === 'done' ? 'E2E_Local_Search_Room_Incomplete_Since' : 'E2E_Local_Search_Room_Indexed_Since', {
								date: formatDateAndTime(coverage.since),
							})}
				</Text>
			)}
		</LocalSearchIndexStatusPanel>
	);
};

export default LocalSearchIndexStatus;
