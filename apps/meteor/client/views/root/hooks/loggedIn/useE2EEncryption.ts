import { isE2EEReady } from '@rocket.chat/ddp-client/e2ee';
import { useUserId, useSetting, useRouter, useLayout } from '@rocket.chat/ui-contexts';
import { useEffect } from 'react';

import { e2e, e2eeEngines, e2ePasswordPrompts, startE2EE } from '../../../../lib/e2ee';
import { onClientBeforeSendMessage } from '../../../../lib/onClientBeforeSendMessage';
import { onClientMessageReceived } from '../../../../lib/onClientMessageReceived';
import { useE2EEState } from '../../../room/hooks/useE2EEState';

export const useE2EEncryption = () => {
	const userId = useUserId();
	const enabled = useSetting('E2E_Enable', false);
	const router = useRouter();
	// we don't care about the reactivity of this boolean
	const adminEmbedded = useLayout().isEmbedded && router.getLocationPathname().startsWith('/admin');

	useEffect(() => {
		if (!userId) {
			return;
		}

		if (enabled && !adminEmbedded) {
			startE2EE(userId).catch((error) => console.error('Error starting E2EE', error));
		} else {
			e2e.setState('DISABLED');
		}
	}, [adminEmbedded, enabled, userId]);

	const state = useE2EEState();
	const ready = isE2EEReady(state);

	const postQuantumEnabled = useSetting('E2E_Enable_Post_Quantum', false);

	useEffect(() => {
		if (postQuantumEnabled && state === 'READY') {
			e2ePasswordPrompts.askPasswordForNewKey();
		}
	}, [postQuantumEnabled, state]);

	const mentionsEnabled = useSetting('E2E_Enabled_Mentions', true);
	const usernamePattern = useSetting('UTF8_User_Names_Validation', '[0-9a-zA-Z-_.]+');
	const mentionPattern = mentionsEnabled ? usernamePattern : undefined;

	useEffect(() => {
		if (!ready) {
			return;
		}

		const offClientMessageReceived = onClientMessageReceived.use((message) => e2eeEngines.decryptReceivedMessage(message));
		const offClientBeforeSendMessage = onClientBeforeSendMessage.use((message) =>
			e2eeEngines.encryptMessageToSend(message, { mentionPattern }),
		);

		return () => {
			offClientMessageReceived();
			offClientBeforeSendMessage();
		};
	}, [mentionPattern, ready]);
};
