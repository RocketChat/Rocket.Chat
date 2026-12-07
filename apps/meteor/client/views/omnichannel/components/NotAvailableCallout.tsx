import { Callout } from '@rocket.chat/fuselage';
import { ContextualbarContent } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

const NotAvailableCallout = () => {
	const { t } = useTranslation();

	return (
		<ContextualbarContent spaced>
			<Callout type='danger'>{t('Not_Available')}</Callout>
		</ContextualbarContent>
	);
};

export default NotAvailableCallout;
