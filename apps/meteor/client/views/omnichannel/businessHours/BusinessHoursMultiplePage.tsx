import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import { Page, PageHeader, PageContent } from '@rocket.chat/ui-client';
import { useRouter } from '@rocket.chat/ui-contexts';
import { lazy } from 'react';
import { useTranslation } from 'react-i18next';

import { useToggleBusinessHours } from './useToggleBusinessHours';

const BusinessHoursTable = lazy(() => import('./BusinessHoursTable'));

const BusinessHoursMultiplePage = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const { canToggleBusinessHours, setBusinessHoursEnabled, isPending } = useToggleBusinessHours();

	return (
		<Page>
			<PageHeader title={t('Business_Hours')}>
				<ButtonGroup>
					{canToggleBusinessHours && (
						<Button disabled={isPending} onClick={() => setBusinessHoursEnabled(false)}>
							{t('Disable_business_hours')}
						</Button>
					)}
					<Button icon='plus' onClick={() => router.navigate('/omnichannel/businessHours/new')}>
						{t('New')}
					</Button>
				</ButtonGroup>
			</PageHeader>
			<PageContent>
				<BusinessHoursTable />
			</PageContent>
		</Page>
	);
};

export default BusinessHoursMultiplePage;
