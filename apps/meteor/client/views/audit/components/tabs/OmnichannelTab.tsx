import { Field, FieldLabel, FieldRow, FieldError, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import FieldPair from '../../../../components/FieldPair';
import AutoCompleteAgent from '../../../omnichannel/components/AutoCompleteAgent';
import type { AuditFields } from '../../hooks/useAuditForm';
import VisitorAutoComplete from '../forms/VisitorAutoComplete';

export type OmnichannelTabProps = {
	form: UseFormReturn<AuditFields>;
	actions?: ReactNode;
};

const OmnichannelTab = ({ form: { control }, actions }: OmnichannelTabProps) => {
	const { t } = useTranslation();

	const { field: visitorField, fieldState: visitorFieldState } = useController({
		name: 'visitor',
		control,
		rules: { required: true },
	});
	const { field: agentField, fieldState: agentFieldState } = useController({
		name: 'agent',
		control,
		rules: { required: true },
	});

	return (
		<FieldPair
			start={
				<Field>
					<FieldLabel>{t('Visitor')}</FieldLabel>
					<FieldRow>
						<VisitorAutoComplete
							value={visitorField.value}
							error={!!visitorFieldState.error}
							onChange={visitorField.onChange}
							placeholder={t('Username_Placeholder')}
						/>
					</FieldRow>
					{visitorFieldState.error?.type === 'required' && <FieldError>{t('Required_field', { field: t('Visitor') })}</FieldError>}
					{visitorFieldState.error?.type === 'validate' && <FieldError>{visitorFieldState.error.message}</FieldError>}
				</Field>
			}
			end={
				<Field>
					<FieldLabel>{t('Agent')}</FieldLabel>
					<FieldRow>
						<Stack direction='row' align='center' grow gap='x8'>
							<AutoCompleteAgent
								error={(() => {
									if (agentFieldState.error?.type === 'required') {
										return t('Required_field', { field: t('Agent') });
									}

									return agentFieldState.error?.message;
								})()}
								value={agentField.value}
								onChange={agentField.onChange}
								placeholder={t('Username_Placeholder')}
							/>
							{actions}
						</Stack>
					</FieldRow>
					{agentFieldState.error?.type === 'required' && <FieldError>{t('Required_field', { field: t('Agent') })}</FieldError>}
					{agentFieldState.error?.type === 'validate' && <FieldError>{agentFieldState.error.message}</FieldError>}
				</Field>
			}
		/>
	);
};

export default OmnichannelTab;
