import { Page, PageHeader, PageContent, links, GenericNoResults } from '@rocket.chat/ui-client';
import { useRole, useRouter } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

const BusinessHoursDisabledPage = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const isAdmin = useRole('admin');

	return (
		<Page>
			<PageHeader title={t('Business_Hours')} />
			<PageContent>
				{isAdmin ? (
					<GenericNoResults
						icon='clock'
						title={t('Business_hours_is_disabled')}
						description={t('Business_hours_is_disabled_description')}
						buttonTitle={t('Enable_business_hours')}
						buttonAction={() => router.navigate('/admin/settings/Omnichannel')}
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
