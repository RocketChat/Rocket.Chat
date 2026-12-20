import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useJumpToMessage } from './useJumpToMessage';

const navigate = jest.fn();

const render = () =>
	renderHook(() => useJumpToMessage(), {
		wrapper: mockAppRoot()
			.withRouter({
				navigate,
				getLocationPathname: () => '/group/secret',
				getSearchParameters: () => ({ tab: 'search', msg: 'old', jumpContext: 'jumpToUnread' }),
			})
			.build(),
	}).result.current;

afterEach(() => navigate.mockClear());

describe('useJumpToMessage', () => {
	it('sets the message in the search of the current location and keeps the other parameters', () => {
		render()('m1');

		expect(navigate).toHaveBeenCalledWith({ pathname: '/group/secret', search: { tab: 'search', msg: 'm1' } }, { replace: true });
	});

	it('sets the context of the jump', () => {
		render()('m1', 'jumpToUnread');

		expect(navigate).toHaveBeenCalledWith(
			{ pathname: '/group/secret', search: { tab: 'search', msg: 'm1', jumpContext: 'jumpToUnread' } },
			{ replace: true },
		);
	});

	it('clears the jump with null', () => {
		render()(null);

		expect(navigate).toHaveBeenCalledWith({ pathname: '/group/secret', search: { tab: 'search' } }, { replace: true });
	});
});
