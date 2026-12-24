import { useE2EE } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

export const useE2EERoom = (rid: string) => {
	const { getRoom } = useE2EE();
	const { data } = useQuery({
		queryKey: ['e2eRoom', rid],
		queryFn: () => getRoom(rid),
	});

	return data;
};
