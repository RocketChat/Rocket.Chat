import { InfoPanelField, InfoPanelLabel, InfoPanelText, useHasLicenseModule } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

type MaxChatsPerAgentDisplayProps = {
	maxNumberSimultaneousChat?: number;
};

const MaxChatsPerAgentDisplay = ({ maxNumberSimultaneousChat = 0 }: MaxChatsPerAgentDisplayProps) => {
	const { t } = useTranslation();
	const { data: hasLicense = false } = useHasLicenseModule('livechat-enterprise');

	if (!hasLicense) {
		return null;
	}

	return (
		<InfoPanelField>
			<InfoPanelLabel>{t('Max_number_of_chats_per_agent')}</InfoPanelLabel>
			<InfoPanelText>{maxNumberSimultaneousChat}</InfoPanelText>
		</InfoPanelField>
	);
};

export default MaxChatsPerAgentDisplay;
