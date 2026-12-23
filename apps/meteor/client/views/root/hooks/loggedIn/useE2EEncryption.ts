import { isE2EEPinnedMessage, type IRoom, type IMessage } from '@rocket.chat/core-typings';
import {
	useConnectionStatus,
	useUserId,
	useSetting,
	useRouter,
	useLayout,
	useStream,
	useToastMessageDispatch,
	useUser,
} from '@rocket.chat/ui-contexts';
import { useEffect, useRef } from 'react';

import { MentionsParser } from '../../../../../lib/MentionsParser';
import { useIsFederationEnabled } from '../../../../hooks/useIsFederationEnabled';
import { useStoredItem } from '../../../../hooks/useStoredItem';
import { e2e } from '../../../../lib/e2ee';
import { startMatrix } from '../../../../lib/e2ee/matrix/MatrixClient';
import { reconnectMatrix, wakeMatrix } from '../../../../lib/e2ee/matrix/MatrixWake';
import { onClientBeforeSendMessage } from '../../../../lib/onClientBeforeSendMessage';
import { onClientMessageReceived } from '../../../../lib/onClientMessageReceived';
import { STORAGE_KEYS } from '../../../../lib/sdk/storage';
import { Rooms } from '../../../../stores';
import { useMatrixSessionUserId } from '../../../e2e/useMatrixRecoveryStatus';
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
			void e2e.startClient(userId).catch((error) => dispatchToastMessage({ type: 'error', message: error }));
		} else {
			e2e.disableClient();
		}
	}, [adminEmbedded, dispatchToastMessage, enabled, userId]);

	const state = useE2EEState();
	const ready = state === 'READY' || state === 'SAVE_PASSWORD';
	const listenersAttachedRef = useRef(false);

	const mentionsEnabled = useSetting('E2E_Enabled_Mentions', true);
	const me = useUser()?.username || '';
	const pattern = useSetting('UTF8_User_Names_Validation', '[0-9a-zA-Z-_.]+');
	const useRealName = useSetting('UI_Use_Real_Name', false);

	useEffect(() => {
		if (!ready) {
			return;
		}

		if (listenersAttachedRef.current) {
			return;
		}

		const offClientMessageReceived = onClientMessageReceived.use(async (msg) => {
			if (msg.content?.algorithm === 'm.megolm.v1.aes-sha2') return msg;
			const e2eRoom = await e2e.getInstanceByRoomId(msg.rid);
			if (!e2eRoom?.shouldConvertReceivedMessages()) {
				return msg;
			}

			if (isE2EEPinnedMessage(msg)) {
				return e2e.decryptPinnedMessage(msg);
			}

			return e2e.decryptMessage(msg);
		});

		// Encrypt messages before sending
		const offClientBeforeSendMessage = onClientBeforeSendMessage.use(async (message) => {
			const e2eRoom = await e2e.getInstanceByRoomId(message.rid);

			if (!e2eRoom) {
				return message;
			}

			// e2e.getInstanceByRoomId already waits for the room to be available which means this logic needs to be
			// refactored to avoid waiting for the room again
			const subscription = await new Promise<IRoom>((resolve) => {
				const room = Rooms.state.get(message.rid);

				if (room) resolve(room);

				const unsubscribe = Rooms.useStore.subscribe((state) => {
					const room = state.get(message.rid);
					if (room) {
						unsubscribe();
						resolve(room);
					}
				});
			});

			if (subscription.encrypted) {
				e2eRoom.resume();
			} else {
				e2eRoom.pause();
			}

			const shouldConvertSentMessages = await e2eRoom.shouldConvertSentMessages(message);

			if (!shouldConvertSentMessages) return message;

			if (mentionsEnabled) {
				const mentions = new MentionsParser({
					pattern: () => pattern,
					useRealName: () => useRealName,
					me: () => me,
				});

				const e2eMentions: IMessage['e2eMentions'] = {
					e2eUserMentions: mentions.getUserMentions(message.msg),
					e2eChannelMentions: mentions.getChannelMentions(message.msg),
				};

				message.e2eMentions = e2eMentions;
			}

			// Should encrypt this message.
			const encryptedMessage = await e2eRoom.encryptMessage(message);
			return encryptedMessage;
		});

		listenersAttachedRef.current = true;

		return () => {
			offClientMessageReceived();
			offClientBeforeSendMessage();
			listenersAttachedRef.current = false;
		};
	}, [me, mentionsEnabled, pattern, ready, useRealName]);
};
