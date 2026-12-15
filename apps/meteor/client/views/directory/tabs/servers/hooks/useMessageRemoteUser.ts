import { useEndpoint, useRouter, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';

/** Opens a direct message with a user of another server, created by their JID as the new direct message screen does (fmn-spiral-6 remote-rooms R6) */
export const useMessageRemoteUser = () => {
	const router = useRouter();
	const dispatchToastMessage = useToastMessageDispatch();
	const createDirectMessage = useEndpoint('POST', '/v1/dm.create');

	const message = useMutation({
		mutationFn: (jid: string) => createDirectMessage({ username: jid }),
		onSuccess: ({ room }) => router.navigate({ name: 'direct', params: { rid: room.rid } }),
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	return {
		message: (jid: string) => message.mutate(jid),
		/** The JID a direct message is being opened with, if any */
		messaging: message.isPending ? message.variables : undefined,
	};
};
