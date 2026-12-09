import { Accordion, AccordionItem, Callout, FieldGroup } from '@rocket.chat/fuselage';
import { ExternalLink, links, PageScrollableContent, useHasLicenseModule } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation, Trans } from 'react-i18next';

import AbacEnabledToggle from './AbacEnabledToggle';
import RequiredAttributesField from './RequiredAttributesField';
import SettingField from './SettingField';
import ContentColumn from '../../../../components/ContentColumn';

const SettingsPage = () => {
	const { t } = useTranslation();
	const { data: hasABAC = false } = useHasLicenseModule('abac');
	const pdpType = useSetting('ABAC_PDP_Type', 'local');

	return (
		<PageScrollableContent paddingInline={0} paddingBlock={24}>
			<ContentColumn>
				<FieldGroup>
					<AbacEnabledToggle hasABAC={hasABAC} />
					<SettingField settingId='ABAC_Enforce_All_Rooms' />
					<RequiredAttributesField />
					<SettingField settingId='ABAC_PDP_Type' />
					{pdpType === 'local' && <SettingField settingId='ABAC_Restrict_To_Owned_Attributes' />}
					{pdpType !== 'local' && <SettingField settingId='ABAC_Attribute_Store' />}
					<SettingField settingId='ABAC_ShowAttributesInRooms' />
					<SettingField settingId='Abac_Cache_Decision_Time_Seconds' />

					{pdpType === 'local' && (
						<Callout>
							<Trans i18nKey='ABAC_Enabled_callout'>
								User attributes are synchronized via LDAP
								<ExternalLink to={links.go.abacLDAPDocs}>Learn more</ExternalLink>
							</Trans>
						</Callout>
					)}

					<Accordion>
						<AccordionItem title={t('ABAC_Classification_Banners')}>
							<FieldGroup>
								<SettingField settingId='ABAC_Classification_Banners_Enabled' />
								<SettingField settingId='ABAC_Classification_Banners_Config' />
							</FieldGroup>
						</AccordionItem>

						<AccordionItem title={t('LDAP_DataSync_ABAC')}>
							<FieldGroup>
								<SettingField settingId='LDAP_Background_Sync_ABAC_Attributes' />
								<SettingField settingId='LDAP_Background_Sync_ABAC_Attributes_Interval' />
								<SettingField settingId='LDAP_ABAC_AttributeMap' />
							</FieldGroup>
						</AccordionItem>

						<AccordionItem title={t('ABAC_Virtru_PDP_Configuration')}>
							<SettingField settingId='ABAC_Virtru_Base_URL' />
							<SettingField settingId='ABAC_Virtru_Client_ID' />
							<SettingField settingId='ABAC_Virtru_Client_Secret' />
							<SettingField settingId='ABAC_Virtru_OIDC_Endpoint' />
							<SettingField settingId='ABAC_Virtru_Default_Entity_Key' />
							<SettingField settingId='ABAC_Virtru_Attribute_Namespace' />
							<SettingField settingId='ABAC_Virtru_Sync_Interval' />
							<SettingField settingId='ABAC_Virtru_Test_Connection' />
						</AccordionItem>
					</Accordion>
				</FieldGroup>
			</ContentColumn>
		</PageScrollableContent>
	);
};

export default SettingsPage;
