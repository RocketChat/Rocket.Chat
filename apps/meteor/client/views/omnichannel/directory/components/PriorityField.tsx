import { FormSkeleton, InfoPanelField, InfoPanelLabel, InfoPanelText } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import Info from '../../components/Info';
import { useOmnichannelPriorities } from '../../hooks/useOmnichannelPriorities';
import { usePriorityInfo } from '../hooks/usePriorityInfo';

export type PriorityFieldProps = {
	id: string;
};

const PriorityField = ({ id }: PriorityFieldProps) => {
	const { t } = useTranslation();
	const { enabled } = useOmnichannelPriorities();
	const { data, isLoading, isError } = usePriorityInfo(id);

	if (!enabled) {
		return null;
	}

	if (isLoading) {
		return <FormSkeleton pi={24} />;
	}

	if (isError || !data) {
		return (
			<InfoPanelField>
				<InfoPanelLabel>{t('Priority')}</InfoPanelLabel>
				<InfoPanelText>{t('Unavailable')}</InfoPanelText>
			</InfoPanelField>
		);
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
