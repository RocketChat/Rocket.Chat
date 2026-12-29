import { E2ESession } from '@rocket.chat/ddp-client/e2ee';

import { getDdpSdk } from '../sdk/ddpSdk';
import { clearDecryptedFilesCache } from './clearDecryptedFilesCache';
import { clientDependencies } from './clientDependencies';
import { createPasswordPrompts } from './passwordPrompts';

export const e2e = new E2ESession(clientDependencies);

/** Browsers offer the crypto API only to secure pages. */
export const startE2EE = async (userId: string): Promise<void> => {
	if (!isSecureContext) {
		throw new Error('E2E encryption can only be enabled in secure contexts (HTTPS)');
	}

	return e2e.startClient(userId);
};

export const e2ePasswordPrompts = createPasswordPrompts(e2e);

window.__rocketChatE2E = e2e;

getDdpSdk().account.onLogout(() => {
	void e2e.stopClient();
	void clearDecryptedFilesCache();
});
