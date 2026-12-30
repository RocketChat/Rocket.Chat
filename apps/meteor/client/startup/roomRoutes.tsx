import { appLayout } from '../lib/appLayout';
import { roomCoordinator } from '../lib/rooms/roomCoordinator';
import { router } from '../providers/RouterProvider';
import RoomRoute from '../views/room/RoomRoute';
import MainLayout from '../views/root/MainLayout';

router.defineRoutes(
	roomCoordinator.getRoomRoutes().map(({ id, path, extractOpenRoomParams }) => ({
		id,
		path,
		element: appLayout.wrap(
			<MainLayout>
				<RoomRoute key={id} extractOpenRoomParams={extractOpenRoomParams} />
			</MainLayout>,
		),
	})),
);
