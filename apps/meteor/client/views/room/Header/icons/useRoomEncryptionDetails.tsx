import type { IRoom } from '@rocket.chat/core-typings';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import { useRoomEncryption, type RoomEncryption } from './useRoomEncryption';

const RoomEncryptionModal = lazy(() => import('./RoomEncryptionModal'));

const labelFor = (mode: RoomEncryption) => {
	if (mode === 'matrix') return 'E2E_room_matrix_short';
	if (mode === 'native') return 'Encrypted';
	return 'E2E_room_unknown';
};

export const useRoomEncryptionDetails = (room?: IRoom) => {
	const { t } = useTranslation();
	const setModal = useSetModal();
	const mode = useRoomEncryption(room);
	const label = t(labelFor(mode));
	const open = useStableCallback(() => {
		if (!room || mode === 'clear' || mode === 'checking') return;
		setModal(
			<Suspense fallback={null}>
				<RoomEncryptionModal room={room} mode={mode} title={label} onClose={() => setModal(null)} />
			</Suspense>,
		);
	});
	return { mode, label, open, encrypted: mode === 'matrix' || mode === 'native' };
};
