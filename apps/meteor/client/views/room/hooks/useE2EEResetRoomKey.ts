import type { IRoom } from '@rocket.chat/core-typings';
import { useE2EE, useEndpoint } from '@rocket.chat/ui-contexts';
import type { UseMutationOptions, UseMutationResult } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';

type UseE2EEResetRoomKeyVariables = {
	roomId: IRoom['_id'];
};

export const useE2EEResetRoomKey = (
	options?: Omit<UseMutationOptions<void, Error, UseE2EEResetRoomKeyVariables>, 'mutationFn'>,
): UseMutationResult<void, Error, UseE2EEResetRoomKeyVariables> => {
	const { getRoom } = useE2EE();
	const resetRoomKey = useEndpoint('POST', '/v1/e2e.resetRoomKey');

	return useMutation({
		mutationFn: async ({ roomId }) => {
			const e2eRoom = await getRoom(roomId);
			if (!e2eRoom) {
				throw new Error('Cannot reset room key');
			}

			const { e2eKey, e2eKeyId } = (await e2eRoom.resetKey()) ?? {};

			if (!e2eKey || !e2eKeyId) {
				throw new Error('Cannot reset room key');
			}

			await resetRoomKey({ rid: roomId, e2eKeyId, e2eKey });
		},

		...options,
	});
};
