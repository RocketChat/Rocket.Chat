import { isE2EEReady } from '@rocket.chat/ddp-client/e2ee';
import { startMatrix } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { reconnectMatrix, wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import {
	useConnectionStatus,
	useUserId,
	useSetting,
	useRouter,
	useLayout,
	useStream,
	useToastMessageDispatch,
} from '@rocket.chat/ui-contexts';
import { useMatrixSessionUserId } from '@rocket.chat/ui-e2ee/recovery/useMatrixRecoveryStatus';
import { useEffect, useRef } from 'react';

import { useIsFederationEnabled } from '../../../../hooks/useIsFederationEnabled';
import { useStoredItem } from '../../../../hooks/useStoredItem';
import '../../../../lib/e2ee/matrixHost';
import { e2e, e2eeEngines, startE2EE } from '../../../../lib/e2ee';
import { onClientBeforeSendMessage } from '../../../../lib/onClientBeforeSendMessage';
import { onClientMessageReceived } from '../../../../lib/onClientMessageReceived';
import { STORAGE_KEYS } from '../../../../lib/sdk/storage';
import { useE2EEState } from '../../../room/hooks/useE2EEState';

export const useE2EEncryption = () => {
	const userId = useUserId();
	const dispatchToastMessage = useToastMessageDispatch();
	const enabled = useSetting('E2E_Enable', false);
	const login = useStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	const federationEnabled = useIsFederationEnabled();
	const encryptedRooms = useSetting('Federation_Service_Join_Encrypted_Rooms', false);
	const publish = federationEnabled && encryptedRooms;
	const notifyUser = useStream('notify-user');
	const { connected } = useConnectionStatus();
	const wasConnected = useRef(connected);
	const router = useRouter();
	// we don't care about the reactivity of this boolean
	const adminEmbedded = useLayout().isEmbedded && router.getLocationPathname().startsWith('/admin');

	useEffect(() => {
		if (!userId || !login || adminEmbedded) return;
		const stop = startMatrix(publish);
		useMatrixSessionUserId.setState(userId);
		return () => {
			useMatrixSessionUserId.setState(undefined);
			stop();
		};
	}, [adminEmbedded, publish, login, userId]);

	const matrixUser = publish && login && !adminEmbedded && userId;
	useEffect(() => {
		if (matrixUser) return notifyUser(`${matrixUser}/matrix.e2ee`, wakeMatrix);
	}, [matrixUser, notifyUser]);

	useEffect(() => {
		if (matrixUser && connected && !wasConnected.current) reconnectMatrix();
		wasConnected.current = connected;
	}, [connected, matrixUser]);

	useEffect(() => {
		if (!userId) {
			return;
		}

		if (enabled && !adminEmbedded) {
			startE2EE(userId).catch((error) => dispatchToastMessage({ type: 'error', message: error }));
		} else {
			e2e.closeClient();
		}
	}, [adminEmbedded, dispatchToastMessage, enabled, userId]);

	const ready = isE2EEReady(useE2EEState());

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
