import { FormSkeleton, InfoPanelField, InfoPanelLabel, InfoPanelText, useHasLicenseModule } from '@rocket.chat/ui-client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import Info from '../../components/Info';
import { useSlaInfo } from '../hooks/useSlaInfo';

export type SlaFieldProps = {
	id: string;
};

const SlaField = ({ id }: SlaFieldProps) => {
	const { t } = useTranslation();
	const { data: isEnterprise = false } = useHasLicenseModule('livechat-enterprise');
	const { data, isLoading, isError } = useSlaInfo(id);
	const slaFieldId = useId();

	if (!isEnterprise) {
		return null;
	}

	if (isLoading) {
		return <FormSkeleton pi={24} />;
	}

	if (isError || !data) {
		return (
			<InfoPanelField>
				<InfoPanelLabel>{t('SLA_Policy')}</InfoPanelLabel>
				<InfoPanelText>{t('Unavailable')}</InfoPanelText>
			</InfoPanelField>
		);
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
