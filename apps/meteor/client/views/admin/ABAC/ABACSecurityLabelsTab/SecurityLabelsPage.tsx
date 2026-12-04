import { Callout, FieldGroup, Text } from '@rocket.chat/fuselage';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import SecurityPolicyField from './SecurityPolicyField';
import SecurityLabelsPageBody from './layout/SecurityLabelsPageBody';
import PageNotice from '../../../../components/PageNotice';
import SettingField from '../ABACSettingTab/SettingField';
import { useActiveSecurityPolicy } from '../hooks/useActiveSecurityPolicy';

const defaultRoomLabelHints = {
	none: 'ABAC_Security_Labels_Default_Room_Label_None_Description',
	lowest: 'ABAC_Security_Labels_Default_Room_Label_Lowest_Description',
	highest: 'ABAC_Security_Labels_Default_Room_Label_Highest_Description',
} as const;

const afterSendHints = {
	'keep': 'ABAC_Security_Labels_After_Send_Keep_Description',
	'room-default': 'ABAC_Security_Labels_After_Send_Room_Default_Description',
} as const;

/**
 * Where an administrator sets up security labels: the security policy file the labels come from, whether members
 * label messages, and how labels behave in rooms.
 */
const SecurityLabelsPage = () => {
	const { t } = useTranslation();
	const abacEnabled = useSetting('ABAC_Enabled', false);
	const pdpType = useSetting('ABAC_PDP_Type', 'local');
	const defaultRoomLabel = useSetting<keyof typeof defaultRoomLabelHints>('ABAC_Security_Labels_Default_Room_Label', 'none');
	const display = useSetting<'short' | 'full'>('ABAC_Security_Labels_Display', 'short');
	const afterSend = useSetting<keyof typeof afterSendHints>('ABAC_Security_Labels_After_Send', 'keep');
	const { data: policy } = useActiveSecurityPolicy();

	const unavailable = !abacEnabled || pdpType !== 'local';
	const highest = policy?.description?.classifications.at(-1);
	const exampleMarking = highest && (display === 'full' ? highest.marking : highest.shortMarking);

	const displayHint = (() => {
		if (display === 'full') {
			return exampleMarking
				? t('ABAC_Security_Labels_Display_Full_Example', { marking: exampleMarking })
				: t('ABAC_Security_Labels_Display_Full_Description');
		}
		return exampleMarking
			? t('ABAC_Security_Labels_Display_Short_Example', { marking: exampleMarking })
			: t('ABAC_Security_Labels_Display_Short_Description');
	})();

	return (
		<SecurityLabelsPageBody>
			<FieldGroup>
				{!abacEnabled && (
					<PageNotice>
						<Callout type='info'>{t('ABAC_Security_Labels_Needs_ABAC')}</Callout>
					</PageNotice>
				)}
				{abacEnabled && pdpType !== 'local' && (
					<PageNotice>
						<Callout type='info'>{t('ABAC_Security_Labels_Needs_Local_PDP')}</Callout>
					</PageNotice>
				)}
				<SettingField settingId='ABAC_Security_Labels_Enabled' disabled={unavailable || !policy} />
				<SecurityPolicyField policy={policy} disabled={unavailable} />
				<SettingField settingId='ABAC_Security_Labels_Max_SPIF_Size' disabled={unavailable} />
				<Text is='h3' fontScale='h5'>
					{t('Messages')}
				</Text>
				<SettingField settingId='ABAC_Security_Labels_Required' />
				<SettingField
					settingId='ABAC_Security_Labels_Default_Room_Label'
					hint={t(defaultRoomLabelHints[defaultRoomLabel] ?? defaultRoomLabelHints.none)}
				/>
				<SettingField settingId='ABAC_Security_Labels_Display' hint={displayHint} />
				<SettingField settingId='ABAC_Security_Labels_After_Send' hint={t(afterSendHints[afterSend] ?? afterSendHints.keep)} />
				<SettingField settingId='ABAC_Security_Labels_Allow_Text_Edits' />
			</FieldGroup>
		</SecurityLabelsPageBody>
	);
};

export default SecurityLabelsPage;
