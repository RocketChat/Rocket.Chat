import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useItemListDrag } from '../../hooks/useItemListDrag';
import type { ItemListDragSource, ItemListDropHover, ItemListDropTarget } from '../../hooks/useItemListDrag';
import { useMoveRoomCategory } from '../categories/hooks/useMoveRoomCategory';
import { useSaveCategoryOrder } from '../categories/hooks/useSaveCategoryOrder';
import { useUserSidebarCategories } from '../categories/hooks/useUserSidebarCategories';
import { SIDEBAR_DYNAMIC_GROUP_KEYS } from '../hooks/useCategoryList';
import { useGroupListDrag } from '../hooks/useGroupListDrag';
import type { SidebarRoomListGroup } from '../hooks/useRoomList';
import { getRoomDropTarget } from './getRoomDropTarget';

const isDynamicGroup = (key: string) => SIDEBAR_DYNAMIC_GROUP_KEYS.includes(key);

/**
 * Lets the sidebar categories be reordered by dragging their headers, and a room be dragged into another category.
 */
export const useSidebarListDrag = (
	groups: SidebarRoomListGroup[],
	{ groupKeys, canReorder = true }: { groupKeys: string[]; canReorder?: boolean },
) => {
	const { t } = useTranslation();
	const { customCategories } = useUserSidebarCategories();
	const isFavoritesEnabled = useSetting('Favorite_Rooms', true);
	const saveCategoryOrder = useSaveCategoryOrder();
	const moveRoomCategory = useMoveRoomCategory();
	const { canDragGroup, resolveGroupTarget, onGroupDrop, canMoveGroup, onGroupMove } = useGroupListDrag({
		groups,
		groupKeys,
		canReorder,
		canReorderGroup: (key) => !isDynamicGroup(key),
		canDropGroup: (_source, target) => !isDynamicGroup(target),
		saveGroupOrder: saveCategoryOrder,
		getGroupName: (group) => {
			const roomGroup = groups.find(({ key }) => key === group.key);
			return roomGroup?.translateTitle ? t(roomGroup.title) : group.title;
		},
	});

	const findRoom = (rid: string) => groups.flatMap((group) => group.rooms).find((room) => room.rid === rid);

	const getRoomTarget = (source: ItemListDragSource, group: string) => {
		const room = findRoom(source.key);
		if (!room) {
			return undefined;
		}

		return getRoomDropTarget(room, source.group, group, {
			customCategoryIds: customCategories.map((category) => category._id),
			groupKeys,
			isFavoritesEnabled,
		});
	};

	const resolveTarget = (source: ItemListDragSource, hover: ItemListDropHover): ItemListDropTarget | undefined => {
		if (source.kind === 'item') {
			return getRoomTarget(source, hover.group) === undefined ? undefined : { group: hover.group, position: 'inside' };
		}

		return resolveGroupTarget(source, hover);
	};

	const onDrop = async (source: ItemListDragSource, target: ItemListDropTarget) => {
		if (source.kind === 'group' && target.position !== 'inside') {
			await onGroupDrop(source, target);
			return;
		}

		const room = findRoom(source.key);
		const categoryTarget = getRoomTarget(source, target.group);
		if (!room || categoryTarget === undefined) {
			return;
		}

		await moveRoomCategory.mutateAsync({
			room: { rid: room.rid, name: room.fname || room.name, isFavorite: !!room.f, categoryId: room.category },
			target: categoryTarget ?? undefined,
		});
	};

	const onMove = async (source: ItemListDragSource, direction: 'up' | 'down') => {
		return onGroupMove(source, direction);
	};

	return useItemListDrag({
		canDrag: (source) => (source.kind === 'item' ? findRoom(source.key)?.t !== 'l' : canDragGroup(source)),
		resolveTarget,
		onDrop,
		canMove: canMoveGroup,
		onMove,
	});
};
