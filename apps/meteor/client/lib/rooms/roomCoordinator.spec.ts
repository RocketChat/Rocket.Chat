import { roomCoordinator } from './roomCoordinator';

jest.mock('../../providers/RouterProvider', () => ({ router: {} }));

const extractOpenRoomParams = ({ name }: Record<string, string | null | undefined>) => ({ type: 'c' as const, reference: name ?? '' });

it('lists only the room types that open a room at a path of their own', () => {
	roomCoordinator.add({ identifier: 'c', route: { name: 'channel', path: '/channel/:name/:tab?/:context?' } }, { extractOpenRoomParams });
	roomCoordinator.add({ identifier: 'no-path', route: { name: 'direct' } }, { extractOpenRoomParams });
	roomCoordinator.add({ identifier: 'no-room', route: { name: 'home', path: '/home' } }, {});
	roomCoordinator.add({ identifier: 'no-route' }, {});

	expect(roomCoordinator.getRoomRoutes()).toEqual([{ id: 'channel', path: '/channel/:name/:tab?/:context?', extractOpenRoomParams }]);
});
