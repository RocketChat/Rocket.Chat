import { CardGridItem } from '@rocket.chat/fuselage';
import { Page, PageHeader, PageScrollableContentWithShadow, useHasLicenseModule } from '@rocket.chat/ui-client';
import { usePermission } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import PageDescription from './layout/PageDescription';
import ReportsGrid from './layout/ReportsGrid';
import { AgentsSection, ChannelsSection, DepartmentsSection, StatusSection, TagsSection } from './sections';
import NotAuthorizedPage from '../../notAuthorized/NotAuthorizedPage';

const BREAKPOINTS = { xs: 4, sm: 8, md: 8, lg: 12, xl: 6 } as const;

const ReportsPage = () => {
	const { t } = useTranslation();

	const hasPermission = usePermission('view-livechat-reports');
	const { data: isEnterprise = false } = useHasLicenseModule('livechat-enterprise');

	if (!hasPermission || !isEnterprise) {
		return <NotAuthorizedPage />;
	}

	return (
		<Page background='tint'>
			<PageHeader title={t('Reports')} />
			<PageDescription>{t('Omnichannel_Reports_Summary')}</PageDescription>
			<PageScrollableContentWithShadow>
				<ReportsGrid breakpoints={BREAKPOINTS}>
					<StatusSection />
					<ChannelsSection />
					<DepartmentsSection />
					<TagsSection />
					<CardGridItem {...BREAKPOINTS} xl={12}>
						<AgentsSection />
					</CardGridItem>
				</ReportsGrid>
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default ReportsPage;
