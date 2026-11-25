import VideoConfList from './VideoConfList';
import { useVideoConfList } from './useVideoConfList';
import { useRoom } from '../../../contexts/RoomContext';

const VideoConfListWithData = () => {
	const room = useRoom();
	const { isPending, data, error, refetch, fetchNextPage } = useVideoConfList({ roomId: room._id });

	return (
		<VideoConfList
			loading={isPending}
			videoConfs={data?.videoConfs ?? []}
			total={data?.total ?? 0}
			error={error ?? undefined}
			reload={refetch}
			loadMoreItems={fetchNextPage}
		/>
	);
};

export default VideoConfListWithData;
