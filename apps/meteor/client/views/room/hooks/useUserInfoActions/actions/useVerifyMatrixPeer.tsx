import type { IRoom } from '@rocket.chat/core-typings';
import { useSetModal, useUserCard } from '@rocket.chat/ui-contexts';
import { lazy, Suspense } from 'react';

const VerifyUserModal = lazy(() => import('./VerifyUserModal'));

export default function useVerifyMatrixPeer() {
	const setModal = useSetModal();
	const { closeUserCard } = useUserCard();

	return (room: IRoom, peer: string, memberId?: string): void => {
		closeUserCard();
		setModal(
			<Suspense fallback={null}>
				<VerifyUserModal
					key={JSON.stringify([room._id, peer])}
					room={room}
					peer={peer}
					memberId={memberId}
					onClose={() => setModal(null)}
				/>
			</Suspense>,
		);
	};
}
