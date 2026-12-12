import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import { ContextualbarDialog, Page, PageHeader, PageScrollableContentWithShadow } from '@rocket.chat/ui-client';
import { useRouteParameter, useRouter } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import PasskeyInfoWithData from './PasskeyInfoWithData';
import PasskeysTableWithData from './PasskeysTableWithData';
import { useAddPasskey } from './useAddPasskey';
import { useSupportsPasskeys } from './useSupportsPasskeys';

const AccountPasskeysPage = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const context = useRouteParameter('context');
	const passkeyId = useRouteParameter('id');
	const addPasskey = useAddPasskey();
	const supportsPasskeys = useSupportsPasskeys();

	const openPasskey = (id: string) => router.navigate({ name: 'passkeys', params: { context: 'info', id } });
	const closePasskey = () => router.navigate({ name: 'passkeys', params: {} });

	return (
		<Page flexDirection='row'>
			<Page>
				<PageHeader title={t('Passkeys')}>
					<ButtonGroup>
						<Button
							icon='plus'
							variant='primary'
							disabled={!supportsPasskeys}
							loading={addPasskey.isPending}
							onClick={() => addPasskey.mutate()}
						>
							{t('Add_passkey')}
						</Button>
					</ButtonGroup>
				</PageHeader>
				<PageScrollableContentWithShadow>
					<PasskeysTableWithData supportsPasskeys={supportsPasskeys} onOpen={openPasskey} />
				</PageScrollableContentWithShadow>
			</Page>
			{context === 'info' && passkeyId && (
				<ContextualbarDialog onClose={closePasskey}>
					<PasskeyInfoWithData passkeyId={passkeyId} onClose={closePasskey} />
				</ContextualbarDialog>
			)}
		</Page>
	);
};

export default AccountPasskeysPage;
