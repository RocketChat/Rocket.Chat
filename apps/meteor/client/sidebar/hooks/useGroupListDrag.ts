import { useTranslation } from 'react-i18next';

import type { ItemListDragSource, ItemListDropHover, ItemListDropTarget } from '../../hooks/useItemListDrag';

export type GroupListDragGroup = {
	key: string;
	title: string;
};

type GroupMove = {
	target: string;
	position: 'before' | 'after';
};

export const moveKey = (keys: readonly string[], key: string, target: string, position: 'before' | 'after'): string[] => {
	if (key === target || !keys.includes(key) || !keys.includes(target)) {
		return [...keys];
	}

	const rest = keys.filter((currentKey) => currentKey !== key);
	const index = rest.indexOf(target) + (position === 'after' ? 1 : 0);
	return [...rest.slice(0, index), key, ...rest.slice(index)];
};

export const resolveGroupDropTarget = (
	groupKeys: readonly string[],
	sourceKey: string,
	hoverGroup: string,
	half: ItemListDropHover['half'],
	canDropGroup: (sourceKey: string, targetKey: string) => boolean = () => true,
): ItemListDropTarget | undefined => {
	if (sourceKey === hoverGroup || !canDropGroup(sourceKey, hoverGroup)) {
		return undefined;
	}

	const position = half === 'top' ? 'before' : 'after';
	const reordered = moveKey(groupKeys, sourceKey, hoverGroup, position);
	if (reordered.every((key, index) => key === groupKeys[index])) {
		return undefined;
	}

	return { group: hoverGroup, position };
};

export const getGroupMove = (
	groupKeys: readonly string[],
	sourceKey: string,
	direction: 'up' | 'down',
	canMoveTo: (sourceKey: string, targetKey: string) => boolean = () => true,
): GroupMove | undefined => {
	const index = groupKeys.indexOf(sourceKey);
	if (index === -1) {
		return undefined;
	}

	const target = groupKeys[direction === 'up' ? index - 1 : index + 1];

	if (!target || !canMoveTo(sourceKey, target)) {
		return undefined;
	}

	return { target, position: direction === 'up' ? 'before' : 'after' };
};

type GroupListDragOptions = {
	groups: readonly GroupListDragGroup[];
	groupKeys: readonly string[];
	canReorder?: boolean;
	canReorderGroup?: (key: string) => boolean;
	canDropGroup?: (sourceKey: string, targetKey: string) => boolean;
	saveGroupOrder: (keys: string[]) => Promise<unknown> | unknown;
	getGroupName?: (group: GroupListDragGroup) => string;
};

export const useGroupListDrag = ({
	groups,
	groupKeys,
	canReorder = true,
	canReorderGroup = () => true,
	canDropGroup = () => true,
	saveGroupOrder,
	getGroupName = (group) => group.title,
}: GroupListDragOptions) => {
	const { t } = useTranslation();

	const canDragGroup = (source: ItemListDragSource) => source.kind === 'group' && canReorder && canReorderGroup(source.key);

	const resolveGroupTarget = (source: ItemListDragSource, hover: ItemListDragHover): ItemListDropTarget | undefined => {
		if (source.kind !== 'group') {
			return undefined;
		}

		return resolveGroupDropTarget(groupKeys, source.key, hover.group, hover.half, canDropGroup);
	};

	const onGroupDrop = async (source: ItemListDragSource, target: ItemListDropTarget) => {
		if (source.kind !== 'group' || target.position === 'inside' || !canDragGroup(source) || !canDropGroup(source.key, target.group)) {
			return;
		}

		const resolvedTarget = resolveGroupDropTarget(
			groupKeys,
			source.key,
			target.group,
			target.position === 'before' ? 'top' : 'bottom',
			canDropGroup,
		);
		if (!resolvedTarget) {
			return;
		}

		const reordered = moveKey(groupKeys, source.key, target.group, target.position);
		if (reordered.every((key, index) => key === groupKeys[index])) {
			return;
		}

		await saveGroupOrder(reordered);
	};

	const onGroupMove = async (source: ItemListDragSource, direction: 'up' | 'down') => {
		if (source.kind !== 'group') {
			return undefined;
		}

		const group = groups.find(({ key }) => key === source.key);
		if (!group) {
			return undefined;
		}

		const move = getGroupMove(groupKeys, source.key, direction, canDropGroup);
		if (!move) {
			return t('Group_cannot_move_further', { groupName: getGroupName(group) });
		}

		await saveGroupOrder(moveKey(groupKeys, source.key, move.target, move.position));
		return t('Group_moved_to_position', {
			groupName: getGroupName(group),
			position: groupKeys.indexOf(move.target) + 1,
			total: groupKeys.length,
		});
	};

	return {
		canDragGroup,
		resolveGroupTarget,
		onGroupDrop,
		canMoveGroup: (source: ItemListDragSource) => source.kind === 'group',
		onGroupMove,
	};
};
