import { HeroLayout, HeroLayoutTitle } from '@rocket.chat/layout';
import { useRouteParameter, useSessionDispatch, useSetting, useUserId } from '@rocket.chat/ui-contexts';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import PageLoading from '../../components/PageLoading';
import LoginPage from '../root/MainLayout/LoginPage';
import { useInviteTokenMutation } from './hooks/useInviteTokenMutation';
import { useSamlInviteToken } from './hooks/useSamlInviteToken';
import { useValidateInviteQuery } from './hooks/useValidateInviteQuery';

const InvitePage = () => {
	const { t } = useTranslation();

	const token = useRouteParameter('hash');
	const userId = useUserId();
	const validateInvite = useValidateInviteQuery(token);
	const [, setToken] = useSamlInviteToken();
	const tokenRef = useRef('');

	const getInviteRoomMutation = useInviteTokenMutation();

	const registrationForm = useSetting('Accounts_RegistrationForm');
	const setLoginDefaultState = useSessionDispatch('loginDefaultState');
	const [isLoginStateReady, setIsLoginStateReady] = useState(false);

	useEffect(() => {
		if (validateInvite.isSuccess && validateInvite.data && token) {
			if (registrationForm !== 'Disabled') {
				setLoginDefaultState('invite-register');
			} else {
				setLoginDefaultState('login');
			}
			setIsLoginStateReady(true);
		} else {
			setIsLoginStateReady(false);
		}
	}, [validateInvite.isSuccess, validateInvite.data, token, registrationForm, setLoginDefaultState]);

	useEffect(() => {
		// TODO: this is so hacky, get from the url and set the storage
		setToken(token || null);
	}, [setToken, token]);

	useEffect(() => {
		if (userId && token && !getInviteRoomMutation.submittedAt && tokenRef.current !== token) {
			tokenRef.current = token;
			getInviteRoomMutation.mutate(token);
		}
	}, [getInviteRoomMutation, setToken, token, userId]);

	if (validateInvite.isPending || (validateInvite.isSuccess && validateInvite.data && token && !isLoginStateReady)) {
		return <PageLoading />;
	}

	if (validateInvite.isSuccess && validateInvite.data) {
		return <LoginPage />;
	}

	return (
		<HeroLayout>
			<HeroLayoutTitle>{t('Invalid_or_expired_invite_token')}</HeroLayoutTitle>
		</HeroLayout>
	);
};

export default InvitePage;