import { Page, PageHeader, PageContent, links, GenericNoResults } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import { useToggleBusinessHours } from './useToggleBusinessHours';

const BusinessHoursDisabledPage = () => {
	const { t } = useTranslation();
	const { canToggleBusinessHours, setBusinessHoursEnabled, isPending } = useToggleBusinessHours();

	return (
		<Page>
			<PageHeader title={t('Business_Hours')} />
			<PageContent>
				{canToggleBusinessHours ? (
					<GenericNoResults
						icon='clock'
						title={t('Business_hours_is_disabled')}
						description={t('Business_hours_is_disabled_description_manage')}
						buttonTitle={t('Enable_business_hours')}
						buttonAction={() => {
							if (!isPending) {
								setBusinessHoursEnabled(true);
							}
						}}
						linkText={t('Learn_more_about_business_hours')}
						linkHref={links.go.omnichannelDocs}
					/>
				) : (
					<GenericNoResults
						icon='clock'
						title={t('Business_hours_is_disabled')}
						description={t('Business_hours_is_disabled_description')}
						linkText={t('Learn_more_about_business_hours')}
						linkHref={links.go.omnichannelDocs}
					/>
				)}
			</PageContent>
		</Page>
	);
};

export default BusinessHoursDisabledPage;
