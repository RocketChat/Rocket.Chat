import type { IRoom } from '@rocket.chat/core-typings';
import { Field, FieldLabel, FieldRow, Stack, Text } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import TeamAutocomplete from '../../../../teams/contextualBar/TeamAutocomplete';

export type ChannelToTeamSelectionProps = {
	teamId: IRoom['teamId'];
	onChange: (value: string | string[]) => void;
	onCancel: () => void;
	onConfirm: () => void;
};

const ChannelToTeamSelection = ({ teamId, onCancel, onChange, onConfirm }: ChannelToTeamSelectionProps) => {
	const { t } = useTranslation();
	const teamFieldId = useId();

	return (
		<GenericModal
			variant='warning'
			cancelText={t('Cancel')}
			confirmText={t('Continue')}
			title={t('Teams_Select_a_team')}
			onClose={onCancel}
			onCancel={onCancel}
			onConfirm={onConfirm}
			confirmDisabled={!teamId}
		>
			<Stack gap='x20'>
				<Text>{t('Teams_move_channel_to_team_description_first')}</Text>
				<Text>{t('Teams_move_channel_to_team_description_second')}</Text>
				<Text>{t('Teams_move_channel_to_team_description_third')}</Text>
				<Text>{t('Teams_move_channel_to_team_description_fourth')}</Text>
				<Field>
					<FieldLabel htmlFor={teamFieldId}>{t('Team')}</FieldLabel>
					<FieldRow>
						<TeamAutocomplete id={teamFieldId} onChange={onChange} value={teamId} />
					</FieldRow>
				</Field>
			</Stack>
		</GenericModal>
	);
};

export default ChannelToTeamSelection;
