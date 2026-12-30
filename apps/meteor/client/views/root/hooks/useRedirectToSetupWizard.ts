import { useRole, useRouter, useSetting, useUserId } from '@rocket.chat/ui-contexts';
import { useEffect, useSyncExternalStore } from 'react';

export const useRedirectToSetupWizard = (): void => {
	const userId = useUserId();
	const setupWizardState = useSetting('Show_Setup_Wizard');
	const router = useRouter();
	const isAdmin = useRole('admin');
	const routeName: string | undefined = useSyncExternalStore(router.subscribeToRouteChange, router.getRouteName);

	useEffect(() => {
		if (setupWizardState === undefined || routeName === undefined) {
			return;
		}

		const isWizardInProgress = Boolean(userId) && isAdmin && setupWizardState === 'in_progress';
		const mustRedirect = (!userId && setupWizardState === 'pending') || isWizardInProgress;

		if (mustRedirect && routeName !== 'not-found' && routeName !== 'setup-wizard') {
			router.navigate('/setup-wizard');
		}
	}, [isAdmin, routeName, router, setupWizardState, userId]);
};
