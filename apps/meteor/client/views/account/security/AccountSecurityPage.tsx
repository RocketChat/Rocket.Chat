import { css } from '@rocket.chat/css-in-js';
import { Accordion, AccordionItem, ButtonGroup, Button, Callout, Stack, Text, useStyle } from '@rocket.chat/fuselage';
import { Page, PageHeader, PageScrollableContentWithShadow, PageFooter } from '@rocket.chat/ui-client';
import { useLocationHash, useSetting, useUser } from '@rocket.chat/ui-contexts';
import MatrixDevices from '@rocket.chat/ui-e2ee/devices/MatrixDevices';
import { useId } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import ContentColumn from '../../../components/ContentColumn';
import { useRequire2faSetup } from '../../hooks/useRequire2faSetup';
import ChangePassword from './ChangePassword';
import EndToEnd from './EndToEnd';
import TwoFactorEmail from './TwoFactorEmail';
import TwoFactorTOTP from './TwoFactorTOTP';

const passwordDefaultValues = { password: '', confirmationPassword: '' };

export type AccountSecurityPageProps = {
	matrixDevicesEnabled: boolean;
};

const AccountSecurityPage = ({ matrixDevicesEnabled }: AccountSecurityPageProps) => {
	const { t } = useTranslation();
	const user = useUser();

	const isEmail2FAAvailableForOAuth = useSetting('Accounts_twoFactorAuthentication_email_available_for_OAuth_users');
	const isOAuthUser = user?.isOAuthUser;
	const isEmail2FAAllowed = !isOAuthUser || isEmail2FAAvailableForOAuth;

	const methods = useForm({
		defaultValues: passwordDefaultValues,
		mode: 'all',
	});
	const {
		reset,
		formState: { isDirty },
	} = methods;

	const twoFactorEnabled = useSetting('Accounts_TwoFactorAuthentication_Enabled');
	const twoFactorTOTP = useSetting('Accounts_TwoFactorAuthentication_By_TOTP_Enabled');
	const twoFactorByEmailEnabled = useSetting('Accounts_TwoFactorAuthentication_By_Email_Enabled');
	const e2eEnabled = useSetting('E2E_Enable');
	const allowPasswordChange = useSetting('Accounts_AllowPasswordChange');
	const showEmailTwoFactor = twoFactorByEmailEnabled && isEmail2FAAllowed;

	const passwordFormId = useId();

	const require2faSetup = useRequire2faSetup();
	const hash = useLocationHash();
	const showMatrixDevices =
		matrixDevicesEnabled && ['#matrix-devices', '#matrix-restore', '#matrix-verify', '#matrix-rotate'].includes(hash);
	const matrixSection = useStyle(css`
		& > .rcx-accordion-item__bar[aria-expanded='true'] {
			min-height: auto;
			padding-block-end: 0.25rem;
		}

		& > .rcx-accordion-item__panel--expanded {
			padding-block-start: 0;
		}
	`);

	return (
		<Page>
			<PageHeader title={t('Security')} />
			<PageScrollableContentWithShadow>
				<ContentColumn>
					{allowPasswordChange && (
						<FormProvider {...methods}>
							<Accordion>
								<AccordionItem title={t('Password')} defaultExpanded={!require2faSetup && !showMatrixDevices}>
									<ChangePassword id={passwordFormId} />
								</AccordionItem>
							</Accordion>
						</FormProvider>
					)}
					<Accordion>
						{(twoFactorTOTP || showEmailTwoFactor) && twoFactorEnabled && (
							<AccordionItem defaultExpanded={require2faSetup} title={t('Two Factor Authentication')}>
								<Stack gap='x24'>
									{require2faSetup && (
										<Callout type='warning' title={t('Enable_two-factor_authentication')}>
											{t('Enable_two-factor_authentication_callout_description')}
										</Callout>
									)}
									{twoFactorTOTP && <TwoFactorTOTP />}
									{showEmailTwoFactor && <TwoFactorEmail />}
								</Stack>
							</AccordionItem>
						)}
						{e2eEnabled && (
							<AccordionItem
								title={t('End-to-end_encryption')}
								aria-label={t('End-to-end_encryption')}
								defaultExpanded={!twoFactorEnabled && !showMatrixDevices}
								data-qa-type='e2e-encryption-section'
							>
								{matrixDevicesEnabled && <Text>{t('Federation_Matrix_Recovery_native_password')}</Text>}
								<EndToEnd />
							</AccordionItem>
						)}
						{matrixDevicesEnabled && (
							<AccordionItem id='matrix-devices' className={matrixSection} title={t('Federation_Matrix_Devices')} defaultExpanded>
								<MatrixDevices />
							</AccordionItem>
						)}
					</Accordion>
				</ContentColumn>
			</PageScrollableContentWithShadow>
			<PageFooter isDirty={isDirty}>
				<ButtonGroup>
					<Button onClick={() => reset(passwordDefaultValues)}>{t('Cancel')}</Button>
					<Button form={passwordFormId} variant='primary' disabled={!isDirty} type='submit'>
						{t('Save_changes')}
					</Button>
				</ButtonGroup>
			</PageFooter>
		</Page>
	);
};

export default AccountSecurityPage;
