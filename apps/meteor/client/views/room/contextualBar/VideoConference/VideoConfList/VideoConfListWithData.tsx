import { useRoomToolbox } from '@rocket.chat/ui-contexts';

import { useRoom } from '../../../contexts/RoomContext';
import { useVideoConfList } from './useVideoConfList';
import VideoConfList from './VideoConfList';

const VideoConfListWithData = () => {
	const room = useRoom();
	const { closeTab } = useRoomToolbox();
	const { isPending, data, error, refetch, fetchNextPage } = useVideoConfList({ roomId: room._id });

	return (
		<VideoConfList
			loading={isPending}
			videoConfs={data?.videoConfs ?? []}
			total={data?.total ?? 0}
			error={error ?? undefined}
			reload={refetch}
			loadMoreItems={fetchNextPage}
			onClose={closeTab}
		/>
	);
};

export default VideoConfListWithData;
