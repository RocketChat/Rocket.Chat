import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

import { roomsQueryKeys } from '../../lib/queryKeys';

type UseMemberExistsProps = { roomId: string; username: string };

type UseMemberExistsOptions = { staleTime?: number };

export const useMemberExists = ({ roomId, username }: UseMemberExistsProps, options: UseMemberExistsOptions = {}) => {
	const checkMember = useEndpoint('GET', '/v1/rooms.isMember');

	return useQuery({
		queryKey: roomsQueryKeys.isMember(roomId, username),
		queryFn: () => checkMember({ roomId, username }),
		...options,
	});
};
