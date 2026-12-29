import { hasMatrixUse } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useCurrentModal, useSetModal } from '@rocket.chat/ui-contexts';
import { useRef } from 'react';

import { useMatrixClient } from '../client/MatrixClientContext.js';
import MatrixLogoutModal from './MatrixLogoutModal.js';
import { useReviewMatrixLogout } from './useMatrixLogout.js';

// Only explicit actions that end this login may be deferred. Server revocation and cleanup never depend on the modal.
export const useProtectMatrixLogout = (action: () => void, reason: 'logout' | 'reset' | 'other-session' = 'logout') => {
	const { getDevice, getToken } = useMatrixClient().login;
	const setModal = useSetModal();
	const currentModal = useCurrentModal();
	const getCurrentModal = useStableCallback(() => currentModal);
	const review = useReviewMatrixLogout();
	const request = useRef<symbol | undefined>(undefined);
	return useStableCallback(() => {
		const device = reason !== 'other-session' && getDevice();
		if (!device || !hasMatrixUse(`rc-matrix:${device}`)) {
			action();
			return;
		}

		const login = getToken();
		const id = Symbol();
		request.current = id;
		const active = () => request.current === id && getDevice() === device && getToken() === login;
		const close = () => setModal(null);
		const proceed = () => {
			close();
			if (active()) action();
		};
		if (reason === 'reset') {
			setModal(<MatrixLogoutModal device={device} reset onCancel={close} onExit={proceed} />);
			return;
		}

		const reviewing = () => active() && currentModal === getCurrentModal();
		void review(device, login, reviewing).then((initial) => {
			if (!reviewing()) return;
			if (initial === 'exit') return action();
			setModal(<MatrixLogoutModal device={device} reset={false} initial={initial} onCancel={close} onExit={proceed} />);
		});
	});
};
