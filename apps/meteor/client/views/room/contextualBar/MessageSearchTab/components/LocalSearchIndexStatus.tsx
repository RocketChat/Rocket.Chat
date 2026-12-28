import { Callout, Tag, Text } from '@rocket.chat/fuselage';
import { useFormatDateAndTime } from '@rocket.chat/ui-client';
import type { E2EESearchRoomCoverage } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import LocalSearchIndexStatusPanel from '../layout/LocalSearchIndexStatusPanel';

export type LocalSearchIndexStatusProps = {
	coverage: E2EESearchRoomCoverage | undefined;
};

/**
 * The state of the local search index for this room, above the local search results.
 */
const LocalSearchIndexStatus = ({ coverage }: LocalSearchIndexStatusProps) => {
	const { t } = useTranslation();
	const formatDateAndTime = useFormatDateAndTime();
	const incomplete = coverage?.done === false && coverage.backfill !== 'finished' ? coverage : undefined;
	const roomIndexed = coverage?.done === true && coverage.limitedSince === undefined;
	const limitedSince = coverage?.done ? coverage.limitedSince : undefined;

	if (!incomplete && !roomIndexed && limitedSince === undefined) return null;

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
			{incomplete && (
				<Text role='status' fontScale='c1' color='hint' data-qa='local-search-index-progress'>
					{incomplete.since === undefined
						? t(incomplete.backfill === 'skipped' ? 'E2E_Local_Search_Room_Incomplete' : 'E2E_Local_Search_Room_Not_Indexed_Yet')
						: t(incomplete.backfill === 'skipped' ? 'E2E_Local_Search_Room_Incomplete_Since' : 'E2E_Local_Search_Room_Indexed_Since', {
								date: formatDateAndTime(incomplete.since),
							})}
				</Text>
			)}
		</LocalSearchIndexStatusPanel>
	);
};

export default LocalSearchIndexStatus;
