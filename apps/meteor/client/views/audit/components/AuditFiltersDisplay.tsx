import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { useFormatDate } from '../../../hooks/useFormatDate';

export type AuditFiltersDisplayProps = {
	users?: IUser['username'][];
	room?: IRoom['name'];
	startDate?: Date;
	endDate?: Date;
	filters?: string;
};

const AuditFiltersDisplay = ({ users, room, startDate, endDate, filters }: AuditFiltersDisplayProps) => {
	const formatDate = useFormatDate();
	const { t } = useTranslation();

	return (
		<>
			<Text truncate>{users?.length ? users.map((user) => `@${user}`).join(' : ') : `#${room}`}</Text>
			{startDate && endDate ? (
				<Text truncate>
					{t('Date_from__startDate__to__endDate__', { startDate: formatDate(startDate), endDate: formatDate(endDate) })}
				</Text>
			) : null}
			{filters ? <Text truncate>{filters}</Text> : null}
		</>
	);
};

export default AuditFiltersDisplay;
