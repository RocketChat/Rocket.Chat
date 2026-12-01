import { Text } from '@rocket.chat/fuselage';
import { FormSkeleton, InfoPanelField, InfoPanelLabel } from '@rocket.chat/ui-client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import Info from '../../components/Info';
import { useSlaInfo } from '../hooks/useSlaInfo';

export type SlaFieldProps = {
	id: string;
};

const SlaField = ({ id }: SlaFieldProps) => {
	const { t } = useTranslation();
	const { data, isLoading, isError } = useSlaInfo(id);
	const slaFieldId = useId();

	if (isLoading) {
		return <FormSkeleton />;
	}

	if (isError || !data) {
		return <Text>{t('Custom_Field_Not_Found')}</Text>;
	}

	const { name } = data;
	return (
		<InfoPanelField>
			<InfoPanelLabel id={slaFieldId}>{t('SLA_Policy')}</InfoPanelLabel>
			<Info aria-labelledby={slaFieldId}>{name}</Info>
		</InfoPanelField>
	);
};

export default SlaField;
