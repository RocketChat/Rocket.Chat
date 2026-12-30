import type { IOAuthApps, IUser } from '@rocket.chat/core-typings';
import { Button, ButtonGroup, Callout, Stack, Text } from '@rocket.chat/fuselage';
import { Form, FormContainer, FormFooter, FormHeader, FormTitle } from '@rocket.chat/layout';
import { useLoginToken, useLogout, useRoute } from '@rocket.chat/ui-contexts';
import { useProtectMatrixLogout } from '@rocket.chat/ui-e2ee/logout/useProtectMatrixLogout';
import { useEffect, useId, useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import CurrentUserDisplay from './CurrentUserDisplay';
import Layout from './Layout';

const getRedirectHost = (redirectUri: string) => {
	try {
		return new URL(redirectUri).host || redirectUri;
	} catch {
		return redirectUri;
	}
};

export type AuthorizationFormPageProps = {
	oauthApp: IOAuthApps;
	redirectUri: string;
	user: IUser;
};

const AuthorizationFormPage = ({ oauthApp, redirectUri, user }: AuthorizationFormPageProps) => {
	const token = useLoginToken() ?? undefined;

	const formLabelId = useId();

	const { t } = useTranslation();

	const homeRoute = useRoute('home');

	const handleCancelButtonClick = () => {
		queueMicrotask(() => {
			homeRoute.push();
		});
		window.close();
	};

	const handleLogoutButtonClick = useProtectMatrixLogout(useLogout());

	const submitRef = useRef<HTMLButtonElement>(null);

	const redirectHost = getRedirectHost(redirectUri || oauthApp.redirectUri.split(',')[0]);

	const hasAuthorized = user.oauth?.authorizedClients?.includes(oauthApp.clientId);

	useEffect(() => {
		if (hasAuthorized) {
			submitRef.current?.click();
		}
	}, [oauthApp.clientId, hasAuthorized]);

	return (
		<Layout>
			<Form method='post' action='' aria-labelledby={formLabelId}>
				<FormHeader>
					<FormTitle id={formLabelId}>{t('core.OAuth_App_Wants_Access', { appName: oauthApp.name })}</FormTitle>
				</FormHeader>
				<FormContainer>
					<Stack gap='x16'>
						<CurrentUserDisplay user={user} />
						<Callout type='warning'>
							<Trans i18nKey='core.OAuth_Full_Access_Warning' t={t} values={{ appName: oauthApp.name }}>
								<strong>{oauthApp.name}</strong>
							</Trans>
						</Callout>
						{redirectHost && (
							<Text is='p' fontScale='p2' color='hint'>
								{t('core.OAuth_Redirect_Notice', { host: redirectHost })}
							</Text>
						)}
					</Stack>
					<input type='hidden' name='access_token' value={token} />
					<input type='hidden' name='client_id' value={oauthApp.clientId} />
					<input type='hidden' name='redirect_uri' value={redirectUri} />
					<input type='hidden' name='response_type' value='code' />
				</FormContainer>
				<FormFooter>
					<Button onClick={handleLogoutButtonClick}>{t('core.Not_you_Log_out')}</Button>
					<ButtonGroup>
						<Button onClick={handleCancelButtonClick}>{t('core.Cancel')}</Button>
						<Button ref={submitRef} type='submit' variant='primary' name='allow' value='yes'>
							{t('core.Authorize')}
						</Button>
					</ButtonGroup>
				</FormFooter>
			</Form>
		</Layout>
	);
};

export default AuthorizationFormPage;
