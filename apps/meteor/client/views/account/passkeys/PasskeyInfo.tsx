import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import {
	ContextualbarFooter,
	ContextualbarScrollableContent,
	InfoPanel,
	InfoPanelField,
	InfoPanelLabel,
	InfoPanelText,
	useFormatDateAndTime,
} from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import { formatPasskeyClient, getPasskeyKind, getPasskeyKindLabel } from './describePasskey';
import type { PasskeyListItem } from './usePasskeys';

export type PasskeyInfoProps = {
	passkey: PasskeyListItem;
	onRename: () => void;
	onRemove: () => void;
};

const PasskeyInfo = ({ passkey, onRename, onRemove }: PasskeyInfoProps) => {
	const { t } = useTranslation();
	const formatDateAndTime = useFormatDateAndTime();

	const createdFrom = formatPasskeyClient(t, passkey.createdFrom);
	const lastUsedFrom = formatPasskeyClient(t, passkey.lastUsedFrom);

	return (
		<>
			<ContextualbarScrollableContent>
				<InfoPanel>
					<InfoPanelField>
						<InfoPanelLabel>{t('Name')}</InfoPanelLabel>
						<InfoPanelText>{passkey.name}</InfoPanelText>
					</InfoPanelField>
					<InfoPanelField>
						<InfoPanelLabel>{t('Type')}</InfoPanelLabel>
						<InfoPanelText>{getPasskeyKindLabel(t, getPasskeyKind(passkey))}</InfoPanelText>
					</InfoPanelField>
					<InfoPanelField>
						<InfoPanelLabel>{t('Passkey_availability')}</InfoPanelLabel>
						<InfoPanelText>{passkey.backedUp ? t('Passkey_synced_description') : t('Passkey_device_bound_description')}</InfoPanelText>
					</InfoPanelField>
					<InfoPanelField>
						<InfoPanelLabel>{t('Passkey_added_at')}</InfoPanelLabel>
						<InfoPanelText>{formatDateAndTime(passkey.createdAt)}</InfoPanelText>
					</InfoPanelField>
					{createdFrom && (
						<InfoPanelField>
							<InfoPanelLabel>{t('Passkey_added_from')}</InfoPanelLabel>
							<InfoPanelText>{createdFrom}</InfoPanelText>
						</InfoPanelField>
					)}
					<InfoPanelField>
						<InfoPanelLabel>{t('Passkey_last_used')}</InfoPanelLabel>
						<InfoPanelText>{passkey.lastUsedAt ? formatDateAndTime(passkey.lastUsedAt) : t('Never')}</InfoPanelText>
					</InfoPanelField>
					{lastUsedFrom && (
						<InfoPanelField>
							<InfoPanelLabel>{t('Passkey_last_used_from')}</InfoPanelLabel>
							<InfoPanelText>{lastUsedFrom}</InfoPanelText>
						</InfoPanelField>
					)}
				</InfoPanel>
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<ButtonGroup stretch>
					<Button onClick={onRename}>{t('Rename_passkey')}</Button>
					<Button variant='danger' onClick={onRemove}>
						{t('Remove_passkey')}
					</Button>
				</ButtonGroup>
			</ContextualbarFooter>
		</>
	);
};

export default PasskeyInfo;
