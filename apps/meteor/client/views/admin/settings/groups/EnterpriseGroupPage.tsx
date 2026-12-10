import { Accordion, Text } from '@rocket.chat/fuselage';
import { PageScrollableContentWithShadow } from '@rocket.chat/ui-client';
import { useRouter } from '@rocket.chat/ui-contexts';
import type { MouseEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import ContentColumn from '../../../../components/ContentColumn';
import { useEditableSettingsGroupSections } from '../../EditableSettingsContext';
import SettingsGroupPage from '../SettingsGroupPage';
import Section from '../SettingsSection';

type EnterpriseGroupPageProps = {
	_id: string;
	i18nLabel: string;
	currentTab?: string;
	hasReset?: boolean;
	onClickBack?: () => void;
};

const subscriptionRoute = { name: 'subscription' } as const;

const EnterpriseGroupPage = ({ _id, i18nLabel, hasReset, currentTab, onClickBack, ...props }: EnterpriseGroupPageProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const handleSubscriptionClick = (event: MouseEvent<HTMLAnchorElement>) => {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}
		event.preventDefault();
		router.navigate(subscriptionRoute);
	};
	const sections = useEditableSettingsGroupSections(_id);

	return (
		<SettingsGroupPage isCustom _id={_id} i18nLabel={i18nLabel} onClickBack={onClickBack} {...props}>
			<PageScrollableContentWithShadow>
				<ContentColumn>
					<Text is='p' fontScale='p2'>
						<Trans
							i18nKey='Workspace_license_is_now_managed_from_the_subscription_page'
							components={{
								// oxlint-disable-next-line jsx-a11y/anchor-has-content -- Trans fills the link with the translated text
								a: <a href={router.buildRoutePath(subscriptionRoute)} onClick={handleSubscriptionClick} />,
							}}
						/>
					</Text>
					<Accordion>
						{sections.map((sectionName) => (
							<Section
								key={sectionName || ''}
								hasReset={hasReset}
								groupId={_id}
								sectionName={sectionName}
								sectionTitle={t('Manual_license_management_deprecated')}
								currentTab={currentTab}
								solo={false}
							/>
						))}
					</Accordion>
				</ContentColumn>
			</PageScrollableContentWithShadow>
		</SettingsGroupPage>
	);
};

export default EnterpriseGroupPage;
