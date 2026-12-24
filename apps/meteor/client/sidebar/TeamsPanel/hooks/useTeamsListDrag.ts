import { useItemListDrag } from '../../../hooks/useItemListDrag';
import type { ItemListDragSource, ItemListDropHover, ItemListDropTarget } from '../../../hooks/useItemListDrag';
import { useGroupListDrag } from '../../hooks/useGroupListDrag';
import { useSaveSidebarTeams } from './useSidebarTeams';
import type { TeamSubscriptions } from './useTeamsList';

export const useTeamsListDrag = (
	teams: TeamSubscriptions[],
	{ teamKeys, canReorder = true }: { teamKeys: string[]; canReorder?: boolean },
) => {
	const { saveTeamOrder } = useSaveSidebarTeams();
	const { canDragGroup, resolveGroupTarget, onGroupDrop, canMoveGroup, onGroupMove } = useGroupListDrag({
		groups: teams,
		groupKeys: teamKeys,
		canReorder,
		saveGroupOrder: saveTeamOrder,
	});

	const resolveTarget = (source: ItemListDragSource, hover: ItemListDropHover): ItemListDropTarget | undefined =>
		resolveGroupTarget(source, hover);

	const onDrop = async (source: ItemListDragSource, target: ItemListDropTarget) => onGroupDrop(source, target);

	const onMove = async (source: ItemListDragSource, direction: 'up' | 'down') => onGroupMove(source, direction);

	return useItemListDrag({
		canDrag: canDragGroup,
		resolveTarget,
		onDrop,
		canMove: canMoveGroup,
		onMove,
	});
};
