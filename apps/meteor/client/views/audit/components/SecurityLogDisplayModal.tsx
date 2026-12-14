import type { IAuditServerUserActor, IAuditServerSystemActor, IAuditServerAppActor } from '@rocket.chat/core-typings';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { GenericModal, InfoPanelField, InfoPanelLabel, InfoPanelText } from '@rocket.chat/ui-client';
import { format } from 'date-fns/format';
import { useTranslation } from 'react-i18next';

import { AppInfoField } from './AppInfoField';
import TableIdentityCell from '../../../components/TableCells/TableIdentityCell';

type SecurityLogDisplayProps = {
	timestamp: string;
	actor: IAuditServerUserActor | IAuditServerSystemActor | IAuditServerAppActor;
	setting: string;
	changedFrom: string;
	changedTo: string;
	onCancel: () => void;
};

const SecurityLogDisplayModal = ({ timestamp, actor, setting, changedFrom, changedTo, onCancel }: SecurityLogDisplayProps) => {
	const { t } = useTranslation();

	return (
		<GenericModal maxHeight={550} icon={null} onClose={onCancel} title={t('Setting_change')}>
			<InfoPanelField is='dl'>
				<InfoPanelLabel is='dt'>{t('Timestamp')}</InfoPanelLabel>
				<InfoPanelText is='dd'>{format(new Date(timestamp), 'MMMM d yyyy, h:mm:ss a')}</InfoPanelText>
			</InfoPanelField>

			{actor.type === 'user' && (
				<InfoPanelField is='dl'>
					<InfoPanelLabel is='dt'>{t('Actor')}</InfoPanelLabel>
					<InfoPanelText is='dd'>
						<TableIdentityCell media={<UserAvatar size='x24' userId={actor._id} />} title={actor.username} />
					</InfoPanelText>
				</InfoPanelField>
			)}

			{actor.type === 'app' && <AppInfoField appId={actor._id} />}

			{actor.type === 'system' && (
				<>
					<InfoPanelField is='dl'>
						<InfoPanelLabel is='dt'>{t('Actor')}</InfoPanelLabel>
						<InfoPanelText is='dd'>{t('System')}</InfoPanelText>
					</InfoPanelField>

					<InfoPanelField is='dl'>
						<InfoPanelLabel is='dt'>{t('Reason')}</InfoPanelLabel>
						<InfoPanelText is='dd'>{actor.reason}</InfoPanelText>
					</InfoPanelField>
				</>
			)}

			<InfoPanelField is='dl'>
				<InfoPanelLabel is='dt'>{t('Setting')}</InfoPanelLabel>
				<InfoPanelText is='dd'>{t(setting)}</InfoPanelText>
			</InfoPanelField>

			<InfoPanelField is='dl'>
				<InfoPanelLabel is='dt'>{t('Changed_from')}</InfoPanelLabel>
				<InfoPanelText is='dd'>{changedFrom}</InfoPanelText>
			</InfoPanelField>

			<InfoPanelField is='dl'>
				<InfoPanelLabel is='dt'>{t('Changed_to')}</InfoPanelLabel>
				<InfoPanelText is='dd'>{changedTo}</InfoPanelText>
			</InfoPanelField>
		</GenericModal>
	);
};

export default SecurityLogDisplayModal;
