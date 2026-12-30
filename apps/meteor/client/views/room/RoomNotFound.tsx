import { NotFoundState } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import RoomLayout from './layout/RoomLayout';
import RoomStateFrame from './layout/RoomStateFrame';

const RoomNotFound = () => {
	const { t } = useTranslation();

	return (
		<RoomLayout
			body={
				<RoomStateFrame>
					<NotFoundState title={t('Room_not_found')} subtitle={t('Room_not_exist_or_not_permission')} />
				</RoomStateFrame>
			}
		/>
	);
};

export default RoomNotFound;
