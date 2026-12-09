import { act, renderHook } from '@testing-library/react';

import { useCollapsedGroups } from './useCollapsedGroups';

const storageKey = 'fuselage-localStorage-sidebarGroups';

beforeEach(() => {
	window.localStorage.removeItem(storageKey);
});

it('applies repeated group toggles to the latest stored state', () => {
	const { result } = renderHook(() => useCollapsedGroups());

	act(() => {
		result.current.handleClick('test53');
		result.current.handleClick('test53');
	});

	expect(result.current.collapsedGroups).toEqual([]);
});
