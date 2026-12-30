import { ConferenceStatePage } from '@rocket.chat/ui-conference/window';
import { UserContext, useUser, useRoute } from '@rocket.chat/ui-contexts';
import { useProtectMatrixLogout } from '@rocket.chat/ui-e2ee/logout/useProtectMatrixLogout';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';

const ConferenceUnauthorizedPage = () => {
	const { t } = useTranslation();
	const user = useUser();
	// Use the raw context logout (not `useLogout`, which redirects to `/`) so we stay on the
	// `/conference/:id` URL — after logging back in, the user lands right back on this conference.
	const { logout } = useContext(UserContext);
	const handleLogout = useProtectMatrixLogout(logout);
	const loginRoute = useRoute('login');

	return (
		<ConferenceStatePage
			icon='warning'
			title={t('You_are_not_authorized_to_view_this_page')}
			subtitle={user?.username && `${t('You_are_logged_in_as')} ${user.username}`}
			// Logged in with the wrong account? Log out without navigating away so the conference route stays and
			// re-login returns here. If somehow not logged in, go to login.
			action={user ? { label: t('Logout'), onClick: handleLogout } : { label: t('Back_to_login'), onClick: () => loginRoute.push() }}
		/>
	);
};

export default ConferenceUnauthorizedPage;
