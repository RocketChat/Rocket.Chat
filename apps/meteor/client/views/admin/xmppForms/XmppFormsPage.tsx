import { Button, ButtonGroup, Callout } from '@rocket.chat/fuselage';
import { ContextualbarDialog, Page, PageContent, PageHeader } from '@rocket.chat/ui-client';
import { useRouteParameter, useRouter, useSetModal, useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import ImportTestFormModal from './ImportTestFormModal';
import XmppFormContextualBar from './XmppFormContextualBar';
import XmppFormContextualBarWithData from './XmppFormContextualBarWithData';
import XmppFormsTable from './XmppFormsTable';
import PageNotice from '../../../components/PageNotice';

/**
 * Lists the forms other XMPP servers can fill in, and opens the one being added or edited beside the list.
 */
const XmppFormsPage = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const setModal = useSetModal();
	const context = useRouteParameter('context');
	const formId = useRouteParameter('id');
	const formsOn = useSetting('XMPP_Server_Forms', false);

	const handleClose = () => router.navigate({ name: 'admin-xmpp-forms', params: {} }, { replace: true });
	const handleAdd = () => router.navigate({ name: 'admin-xmpp-forms', params: { context: 'new' } });

	return (
		<Page flexDirection='row'>
			<Page>
				<PageHeader title={t('XMPP_Forms')}>
					<ButtonGroup>
						<Button onClick={() => setModal(<ImportTestFormModal onClose={() => setModal(null)} />)}>
							{t('XMPP_Forms_Import_Test_Form')}
						</Button>
					</ButtonGroup>
				</PageHeader>
				<PageContent>
					{!formsOn && (
						<PageNotice>
							<Callout type='info' title={t('XMPP_Forms_Off')}>
								{t('XMPP_Forms_Off_Description')}
							</Callout>
						</PageNotice>
					)}
					<XmppFormsTable onAdd={handleAdd} />
				</PageContent>
			</Page>
			{context === 'new' && (
				<ContextualbarDialog onClose={handleClose}>
					<XmppFormContextualBar onClose={handleClose} />
				</ContextualbarDialog>
			)}
			{context === 'edit' && formId && (
				<ContextualbarDialog onClose={handleClose}>
					<XmppFormContextualBarWithData formId={formId} onClose={handleClose} />
				</ContextualbarDialog>
			)}
		</Page>
	);
};

export default XmppFormsPage;
