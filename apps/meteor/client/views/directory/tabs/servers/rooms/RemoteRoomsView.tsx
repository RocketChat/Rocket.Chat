import { useMediaQuery } from '@rocket.chat/fuselage-hooks';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import RemoteRoomsTable from './RemoteRoomsTable';
import { getErrorMessage } from '../../../../../lib/errorHandling';
import { useRemoteRoomActions } from '../hooks/useRemoteRoomActions';
import AddressBar from '../layout/AddressBar';

/** Join a room on another server by its address, or browse another server's rooms (fmn-spiral-6 remote-rooms R1 to R5, R8, R10) */
const RemoteRoomsView = () => {
	const { t } = useTranslation();
	const mediaQuery = useMediaQuery('(min-width: 768px)');
	const [roomAddress, setRoomAddress] = useState('');
	const [serverAddress, setServerAddress] = useState('');
	const [service, setService] = useState<string>();
	const { join, joining, openRoom } = useRemoteRoomActions();

	const queryClient = useQueryClient();
	const browse = useEndpoint('GET', '/v1/xmpp/rooms.browse');
	const { data, isLoading, isError, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
		queryKey: ['directory', 'remote-rooms', service],
		queryFn: ({ pageParam }) => browse({ service: service as string, ...(pageParam && { after: pageParam }) }),
		initialPageParam: undefined as string | undefined,
		getNextPageParam: (lastPage) => lastPage.next,
		enabled: !!service,
		retry: false,
		refetchOnWindowFocus: false,
	});

	const rooms = data?.pages.flatMap((page) => page.rooms) ?? [];

	/** Browsing the server already shown asks it again from the first page, since its rooms may have changed */
	const browseServer = (address: string) => {
		if (address === service) {
			void queryClient.resetQueries({ queryKey: ['directory', 'remote-rooms', address] });
			return;
		}
		setService(address);
	};

	return (
		<>
			<AddressBar
				label={t('Remote_room_address')}
				placeholder={t('Remote_room_address_placeholder')}
				value={roomAddress}
				onChange={setRoomAddress}
				submitLabel={t('Join')}
				onSubmit={(address) => join(address)}
				loading={!!joining && joining === roomAddress.trim()}
			/>
			<AddressBar
				label={t('Remote_server')}
				placeholder={t('Remote_server_placeholder')}
				value={serverAddress}
				onChange={setServerAddress}
				submitLabel={t('Remote_rooms_browse')}
				onSubmit={browseServer}
				loading={!!service && isLoading}
			/>
			<RemoteRoomsTable
				service={data?.pages[0]?.service ?? service}
				rooms={rooms}
				mediaQuery={mediaQuery}
				isLoading={!!service && isLoading}
				error={isError ? getErrorMessage(error, t('Something_went_wrong')) : undefined}
				onRetry={() => refetch()}
				truncated={data?.pages.some((page) => page.truncated) ?? false}
				hasMore={hasNextPage}
				isLoadingMore={isFetchingNextPage}
				onLoadMore={() => fetchNextPage()}
				joining={joining}
				onJoin={(room) => join(room.jid, { passwordProtected: room.passwordProtected, roomName: room.name })}
				onOpen={openRoom}
			/>
		</>
	);
};

export default RemoteRoomsView;
