import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { AuthorizationContext, ServerContext, useRouter, useSetModal, useToastMessageDispatch, useUser } from '@rocket.chat/ui-contexts';
import type { TFunction } from 'i18next';
import { useContext, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { ChatServices } from '../../../../lib/chats/ChatServices';
import { settings } from '../../../../lib/settings';

// The settings context leaves out what a user who manages only selected settings cannot manage.
const getSetting = ((id: string, fallback: unknown) => settings.peek(id) ?? fallback) as ChatServices['getSetting'];

/** What the chat of a room needs from the app, in an object it can hold on to while a send is ongoing. */
export const useChatServices = (): ChatServices => {
	const { callEndpoint } = useContext(ServerContext);
	const { queryPermission, queryAtLeastOnePermission } = useContext(AuthorizationContext);
	const dispatchToastMessage = useStableCallback(useToastMessageDispatch());
	const setModal = useStableCallback(useSetModal());
	const router = useRouter();
	const user = useUser();
	const { t } = useTranslation();

	const stableT = useStableCallback(t) as TFunction;
	const getSearchParameters = useStableCallback(() => router.getSearchParameters());
	const hasPermission = useStableCallback((permission: string, scope?: string) => {
		const [, getSnapshot] = queryPermission(permission, scope);
		return getSnapshot();
	});
	const hasAtLeastOnePermission = useStableCallback((permissions: string[], scope?: string) => {
		const [, getSnapshot] = queryAtLeastOnePermission(permissions, scope);
		return getSnapshot();
	});
	const getUser = useStableCallback(() => user);

	return useMemo(
		() => ({
			callEndpoint,
			dispatchToastMessage,
			setModal,
			router: { getSearchParameters },
			t: stableT,
			getSetting,
			hasPermission,
			hasAtLeastOnePermission,
			getUser,
		}),
		[callEndpoint, dispatchToastMessage, setModal, getSearchParameters, stableT, hasPermission, hasAtLeastOnePermission, getUser],
	);
};
