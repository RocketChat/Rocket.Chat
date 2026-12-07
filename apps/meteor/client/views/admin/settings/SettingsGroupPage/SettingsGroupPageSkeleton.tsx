import { Accordion, Skeleton, Text } from '@rocket.chat/fuselage';
import { Page, PageHeader, PageContent } from '@rocket.chat/ui-client';

import ContentColumn from '../../../../components/ContentColumn';
import SettingsSectionSkeleton from '../SettingsSection/SettingsSectionSkeleton';

const SettingsGroupPageSkeleton = () => (
	<Page>
		<PageHeader title={<Skeleton width='20rem' />} />
		<PageContent>
			<ContentColumn>
				<Text is='p' color='hint' fontScale='p2'>
					<Skeleton />
					<Skeleton />
					<Skeleton width='75%' />
				</Text>
				<Accordion>
					<SettingsSectionSkeleton />
				</Accordion>
			</ContentColumn>
		</PageContent>
	</Page>
);

export default SettingsGroupPageSkeleton;
