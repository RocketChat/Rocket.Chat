import { t } from '../../../lib/i18n';
import { PublicSettingsCachedStore, SubscriptionsCachedStore } from '../../cachedStores';
import { clearDecryptedFilesCache } from '../../lib/e2ee/clearDecryptedFilesCache';
import { rejectWithErrorBody } from '../../lib/rejectWithErrorBody';
import { getDdpSdk } from '../../lib/sdk/ddpSdk';
import { FORGET_SESSION_SETTING_ID } from '../../lib/sdk/meteorBackedSdk';
import { STORAGE_KEYS, getStoredItem } from '../../lib/sdk/storage';
import { sdk } from '../../lib/SDKClient';
import { settings } from '../../lib/settings';
import { dispatchToastMessage } from '../../lib/toast';
import { useUserIdStore } from '../../lib/user';
import { useUserDataSyncReady } from '../../lib/userData';

// Meteor's accounts-password package registers `verifyEmail` server-side; declare
// it here so the typed `sdk.call` accepts it from client code.
declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		verifyEmail(token: string): void;
	}
}

const whenMainReady = (): Promise<void> => {
	const isMainReady = (): boolean => {
		const uid = useUserIdStore.getState();
		if (!uid) return true;

		const subscriptionsReady = SubscriptionsCachedStore.useReady.getState();
		const settingsReady = PublicSettingsCachedStore.useReady.getState();
		const userDataReady = useUserDataSyncReady.getState();

		return userDataReady && subscriptionsReady && settingsReady;
	};

	if (isMainReady()) return Promise.resolve();

	return new Promise((resolve) => {
		const checkAndResolve = () => {
			if (!isMainReady()) return;
			unsubscribeUserId();
			unsubscribeSubscriptions();
			unsubscribeSettings();
			unsubscribeUserData();
			resolve();
		};

		const unsubscribeUserId = useUserIdStore.subscribe(checkAndResolve);
		const unsubscribeSubscriptions = SubscriptionsCachedStore.useReady.subscribe(checkAndResolve);
		const unsubscribeSettings = PublicSettingsCachedStore.useReady.subscribe(checkAndResolve);
		const unsubscribeUserData = useUserDataSyncReady.subscribe(checkAndResolve);
	});
};

let configuredStorageBackend: 'local' | 'session' = 'local';

const applyForgetSessionOnWindowClose = (): void => {
	const forgetSession = Boolean(settings.peek<boolean>(FORGET_SESSION_SETTING_ID) ?? window[FORGET_SESSION_SETTING_ID]);

	const storageBackend = forgetSession ? 'session' : 'local';

	if (configuredStorageBackend === storageBackend) {
		return;
	}

	window[FORGET_SESSION_SETTING_ID] = forgetSession;
	try {
		getDdpSdk().storage?.changeStorageBackend();
	} catch (error) {
		console.warn('[accounts] changeStorageBackend failed', error);
		return;
	}

	configuredStorageBackend = storageBackend;
};

applyForgetSessionOnWindowClose();
settings.observe(FORGET_SESSION_SETTING_ID, applyForgetSessionOnWindowClose);

if (!getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)) {
	void clearDecryptedFilesCache();
}

getDdpSdk().account.onEmailVerificationLink(async (token: string) => {
	try {
		await sdk.rest.post('/v1/users.verifyEmail', { token }).catch(rejectWithErrorBody);
		await whenMainReady();
		dispatchToastMessage({ type: 'success', message: t('Email_verified') });
	} catch (error) {
		await whenMainReady();
		dispatchToastMessage({ type: 'error', message: error });
		throw new Error('verify-email: E-mail not verified', { cause: error });
	}
});
