import { Text } from '@rocket.chat/fuselage';
import { FormSkeleton, InfoPanelField, InfoPanelLabel } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import Info from '../../components/Info';
import { usePriorityInfo } from '../hooks/usePriorityInfo';

export type PriorityFieldProps = {
	id: string;
};

const PriorityField = ({ id }: PriorityFieldProps) => {
	const { t } = useTranslation();
	const { data, isLoading, isError } = usePriorityInfo(id);

	if (isLoading) {
		return <FormSkeleton />;
	}

	if (isError || !data) {
		return <Text>{t('Custom_Field_Not_Found')}</Text>;
	}

	const { dirty, name, i18n } = data;
	return (
		<InfoPanelField>
			<InfoPanelLabel>{t('Priority')}</InfoPanelLabel>
			<Info>{dirty ? name : t(i18n)}</Info>
		</InfoPanelField>
	);
};

export default PriorityField;
