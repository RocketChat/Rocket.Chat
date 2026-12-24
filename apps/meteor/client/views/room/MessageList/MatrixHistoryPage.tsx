import { Button } from '@rocket.chat/fuselage';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { RoomHistoryManager } from '../../../lib/RoomHistoryManager';

type MatrixHistoryPageProps = { rid: string; direction: 'older' | 'newer' };

/** A collapsed page may have no scrollbar to trigger the next history request. */
const MatrixHistoryPage = ({ rid, direction }: MatrixHistoryPageProps) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const load = async () => {
		if (RoomHistoryManager.isLoading(rid)) return;
		try {
			if (direction === 'older') {
				await RoomHistoryManager.getMore(rid);
			} else {
				await RoomHistoryManager.getMoreNext(rid);
			}
		} catch {
			dispatchToastMessage({ type: 'error', message: t('Federation_Matrix_History_load_failed') });
		}
	};

	return (
		<Button size='small' onClick={load}>
			{direction === 'older' ? t('Federation_Matrix_History_older') : t('Federation_Matrix_History_newer')}
		</Button>
	);
};

export default MatrixHistoryPage;
