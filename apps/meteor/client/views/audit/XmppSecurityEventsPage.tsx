import { Page, PageContent, PageHeader } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import XmppSecurityEventsTable from './components/XmppSecurityEventsTable';

/**
 * The XMPP federation's security events for auditors: links, refused servers and refused room entries.
 */
const XmppSecurityEventsPage = () => {
	const { t } = useTranslation();

	return (
		<Page>
			<PageHeader title={t('XMPP_Security_Events')} />
			<PageContent>
				<XmppSecurityEventsTable />
			</PageContent>
		</Page>
	);
};

export default XmppSecurityEventsPage;
