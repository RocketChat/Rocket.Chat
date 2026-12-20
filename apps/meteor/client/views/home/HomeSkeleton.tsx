import { ListSkeleton, Page } from '@rocket.chat/ui-client';

import { RoomSkeleton } from '../room';
import HeaderSkeleton from '../room/Header/HeaderSkeleton';
import HomeSkeletonColumns from './layout/HomeSkeletonColumns';

const HomeSkeleton = () => {
	return (
		<Page>
			<HomeSkeletonColumns
				navigation={
					<>
						<HeaderSkeleton />
						<ListSkeleton listCount={3} />
					</>
				}
				main={<RoomSkeleton />}
			/>
		</Page>
	);
};

export default HomeSkeleton;
