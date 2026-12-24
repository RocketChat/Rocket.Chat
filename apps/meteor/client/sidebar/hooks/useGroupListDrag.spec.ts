import { act, renderHook } from '@testing-library/react';

import { getGroupMove, moveKey, resolveGroupDropTarget, useGroupListDrag } from './useGroupListDrag';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key }),
}));

const groupKeys = ['first', 'middle', 'last'];
const groups = groupKeys.map((key) => ({ key, title: key }));
const source = (key: string) => ({ key, kind: 'group' as const, group: key });

describe('group list drag helpers', () => {
	it('moves a group before or after another group', () => {
		expect(moveKey(groupKeys, 'first', 'middle', 'after')).toEqual(['middle', 'first', 'last']);
		expect(moveKey(groupKeys, 'last', 'middle', 'before')).toEqual(['first', 'last', 'middle']);
	});

	it('does not resolve a self-drop or a no-op reorder', () => {
		expect(resolveGroupDropTarget(groupKeys, 'middle', 'middle', 'top')).toBeUndefined();
		expect(resolveGroupDropTarget(groupKeys, 'middle', 'last', 'top')).toBeUndefined();
	});

	it('rejects targets that are not allowed for the group', () => {
		const canDropGroup = (_sourceKey: string, targetKey: string) => targetKey !== 'last';

		expect(resolveGroupDropTarget(groupKeys, 'first', 'last', 'bottom', canDropGroup)).toBeUndefined();
		expect(resolveGroupDropTarget(groupKeys, 'first', 'middle', 'bottom', canDropGroup)).toEqual({
			group: 'middle',
			position: 'after',
		});
	});

	it('does not return a move beyond either boundary', () => {
		expect(getGroupMove(groupKeys, 'first', 'up')).toBeUndefined();
		expect(getGroupMove(groupKeys, 'last', 'down')).toBeUndefined();
		expect(getGroupMove(groupKeys, 'middle', 'down', (_sourceKey, targetKey) => targetKey !== 'last')).toBeUndefined();
	});
});

describe('useGroupListDrag', () => {
	it('persists upward and downward moves and announces the result', async () => {
		const saveGroupOrder = jest.fn().mockResolvedValue(undefined);
		const { result } = renderHook(() => useGroupListDrag({ groups, groupKeys, saveGroupOrder }));

		await act(async () => {
			await expect(result.current.onGroupMove(source('middle'), 'up')).resolves.toBe('Group_moved_to_position');
		});
		expect(saveGroupOrder).toHaveBeenNthCalledWith(1, ['middle', 'first', 'last']);

		await act(async () => {
			await expect(result.current.onGroupMove(source('middle'), 'down')).resolves.toBe('Group_moved_to_position');
		});
		expect(saveGroupOrder).toHaveBeenNthCalledWith(2, ['first', 'last', 'middle']);
	});

	it('persists a valid drop and ignores self, inside, and stale targets', async () => {
		const saveGroupOrder = jest.fn().mockResolvedValue(undefined);
		const { result } = renderHook(() => useGroupListDrag({ groups, groupKeys, saveGroupOrder }));

		await act(async () => {
			await result.current.onGroupDrop(source('first'), { group: 'middle', position: 'after' });
		});
		expect(saveGroupOrder).toHaveBeenCalledWith(['middle', 'first', 'last']);

		await act(async () => {
			await result.current.onGroupDrop(source('first'), { group: 'first', position: 'before' });
			await result.current.onGroupDrop(source('first'), { group: 'middle', position: 'inside' });
			await result.current.onGroupDrop(source('first'), { group: 'missing', position: 'after' });
		});
		expect(saveGroupOrder).toHaveBeenCalledTimes(1);
	});

	it('announces a boundary failure without persisting', async () => {
		const saveGroupOrder = jest.fn();
		const { result } = renderHook(() => useGroupListDrag({ groups, groupKeys, saveGroupOrder }));

		await act(async () => {
			await expect(result.current.onGroupMove(source('first'), 'up')).resolves.toBe('Group_cannot_move_further');
		});
		expect(saveGroupOrder).not.toHaveBeenCalled();
	});

	it('does not drag groups when reordering is disabled', () => {
		const { result } = renderHook(() =>
			useGroupListDrag({ groups, groupKeys, canReorder: false, saveGroupOrder: jest.fn() }),
		);

		expect(result.current.canDragGroup(source('middle'))).toBe(false);
	});
});
