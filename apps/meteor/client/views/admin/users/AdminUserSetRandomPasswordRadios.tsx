import { FieldHint, FieldLabel, FieldRow, RadioButton } from '@rocket.chat/fuselage';
import { useId } from 'react';
import type { Control, UseFormSetValue } from 'react-hook-form';
import { Controller } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';

import type { UserFormProps } from './AdminUserForm';
import PasswordModeOption from './layout/PasswordModeOption';
import PasswordModeOptions from './layout/PasswordModeOptions';

type AdminUserSetRandomPasswordProps = {
	isNewUserPage: boolean | undefined;
	control: Control<UserFormProps, any>;
	isSmtpEnabled: boolean | undefined;
	setRandomPasswordId: string;
	setValue: UseFormSetValue<UserFormProps>;
};

const AdminUserSetRandomPasswordRadios = ({
	isNewUserPage,
	control,
	isSmtpEnabled,
	setRandomPasswordId,
	setValue,
}: AdminUserSetRandomPasswordProps) => {
	const { t } = useTranslation();

	const setPasswordManuallyId = useId();
	const passwordModeName = useId();

	const handleSetRandomPasswordChange = (onChange: (...event: any[]) => void, value: boolean) => {
		setValue('requirePasswordChange', value);

		onChange(value);
	};

	return (
		<PasswordModeOptions label={t('Password')}>
			<PasswordModeOption
				control={
					<FieldRow>
						<Controller
							control={control}
							name='setRandomPassword'
							defaultValue={isSmtpEnabled && isNewUserPage}
							render={({ field: { ref, onChange, value } }) => (
								<RadioButton
									ref={ref}
									id={setRandomPasswordId}
									name={passwordModeName}
									aria-describedby={isSmtpEnabled ? undefined : `${setRandomPasswordId}-hint`}
									checked={value}
									onChange={() => handleSetRandomPasswordChange(onChange, true)}
									disabled={!isSmtpEnabled}
								/>
							)}
						/>
					</FieldRow>
				}
				label={
					<FieldLabel htmlFor={setRandomPasswordId} disabled={!isSmtpEnabled}>
						{t('Set_randomly_and_send_by_email')}
					</FieldLabel>
				}
			/>
			{!isSmtpEnabled && (
				<FieldHint id={`${setRandomPasswordId}-hint`}>
					<Trans
						i18nKey='Send_Email_SMTP_Warning'
						components={{
							// oxlint-disable-next-line jsx-a11y/anchor-has-content
							a: <a href='/admin/settings/Email' />,
						}}
					/>
				</FieldHint>
			)}
			<PasswordModeOption
				control={
					<FieldRow>
						<Controller
							control={control}
							name='setRandomPassword'
							defaultValue={!isNewUserPage}
							render={({ field: { ref, onChange, value } }) => (
								<RadioButton
									ref={ref}
									id={setPasswordManuallyId}
									name={passwordModeName}
									checked={!value}
									onChange={() => handleSetRandomPasswordChange(onChange, false)}
								/>
							)}
						/>
					</FieldRow>
				}
				label={<FieldLabel htmlFor={setPasswordManuallyId}>{t('Set_manually')}</FieldLabel>}
			/>
		</PasswordModeOptions>
	);
};

export default AdminUserSetRandomPasswordRadios;
