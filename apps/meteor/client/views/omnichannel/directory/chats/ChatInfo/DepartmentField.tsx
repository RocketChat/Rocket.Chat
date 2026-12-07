import { Skeleton, Text } from '@rocket.chat/fuselage';
import { InfoPanelField, InfoPanelLabel } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import Info from '../../../components/Info';
import { useDepartmentInfo } from '../../hooks/useDepartmentInfo';

export type DepartmentFieldProps = {
	departmentId: string;
};

const DepartmentField = ({ departmentId }: DepartmentFieldProps) => {
	const { t } = useTranslation();
	const { data, isLoading, isError } = useDepartmentInfo(departmentId);

	return (
		<InfoPanelField>
			<InfoPanelLabel>{t('Department')}</InfoPanelLabel>
			{isLoading && <Skeleton />}
			{isError && <Text color='danger'>{t('Something_went_wrong')}</Text>}
			{!isLoading && !isError && <Info>{data?.department?.name || t('Department_not_found')}</Info>}
		</InfoPanelField>
	);
};

export default DepartmentField;
