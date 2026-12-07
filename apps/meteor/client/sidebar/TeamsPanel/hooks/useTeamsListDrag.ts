import { useTranslation } from 'react-i18next';

import { useSaveSidebarTeams } from './useSidebarTeams';
import type { TeamSubscriptions } from './useTeamsList';
import { useItemListDrag } from '../../../hooks/useItemListDrag';
import type { ItemListDragSource, ItemListDropHover, ItemListDropTarget } from '../../../hooks/useItemListDrag';

const moveKey = (keys: string[], key: string, target: string, position: 'before' | 'after') => {
	const rest = keys.filter((k) => k !== key);
	const index = rest.indexOf(target) + (position === 'after' ? 1 : 0);
	return [...rest.slice(0, index), key, ...rest.slice(index)];
};

// TODO: Merge this with useSidebarListDrag before Teams Sidebar General Availability
export const useTeamsListDrag = (
	teams: TeamSubscriptions[],
	{ teamKeys, canReorder = true }: { teamKeys: string[]; canReorder?: boolean },
) => {
	const { t } = useTranslation();
	const { saveTeamOrder } = useSaveSidebarTeams();

	const resolveTarget = (source: ItemListDragSource, hover: ItemListDropHover): ItemListDropTarget | undefined => {
		if (hover.group === source.key) {
			return undefined;
		}

		const position = hover.half === 'top' ? 'before' : 'after';
		const reordered = moveKey(teamKeys, source.key, hover.group, position);
		if (reordered.every((key, index) => key === teamKeys[index])) {
			return undefined;
		}

		return { group: hover.group, position };
	};

	const onDrop = async (source: ItemListDragSource, target: ItemListDropTarget) => {
		if (target.position === 'inside') {
			return;
		}

		await saveTeamOrder(moveKey(teamKeys, source.key, target.group, target.position));
	};

	const onMove = async (source: ItemListDragSource, direction: 'up' | 'down') => {
		const team = teams.find(({ key }) => key === source.key);
		if (!team) {
			return undefined;
		}

		const index = teamKeys.indexOf(source.key);
		const neighbor = teamKeys[direction === 'up' ? index - 1 : index + 1];
		if (!neighbor) {
			return t('Group_cannot_move_further', { groupName: team.title });
		}

		await saveTeamOrder(moveKey(teamKeys, source.key, neighbor, direction === 'up' ? 'before' : 'after'));
		return t('Group_moved_to_position', {
			groupName: team.title,
			position: teamKeys.indexOf(neighbor) + 1,
			total: teamKeys.length,
		});
	};

	return useItemListDrag({
		canDrag: (source) => canReorder && source.kind === 'group',
		resolveTarget,
		onDrop,
		onMove,
	});
};
