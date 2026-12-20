import { ListSkeleton } from '@rocket.chat/ui-client';

import RoomComposerSkeleton from './composer/RoomComposer/RoomComposerSkeleton';
import HeaderSkeleton from './Header/HeaderSkeleton';
import RoomLayout from './layout/RoomLayout';

const RoomSkeleton = () => (
	<RoomLayout
		header={<HeaderSkeleton />}
		body={
			<>
				<ListSkeleton />
				<RoomComposerSkeleton />
			</>
		}
	/>
);
export default RoomSkeleton;
