import type { ILivechatRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { cannedResponsesQueryKeys } from '../../../lib/queryKeys';
import { useComposerPopupOptions } from '../contexts/ComposerPopupContext';
import ComposerPopupProvider from './ComposerPopupProvider';

jest.mock('./hooks/useCannedResponsesQuery', () => ({
	__esModule: true,
	default: jest.fn(),
}));

const createOmnichannelRoom = (): ILivechatRoom =>
	({
		_id: 'omni-room-1',
		t: 'l',
		name: 'visitor-room',
		fname: 'Visitor Room',
		u: { _id: 'u1', username: 'visitor' },
		v: { _id: 'v1', username: 'visitor', token: 'token' },
		msgs: 0,
		usersCount: 2,
		_updatedAt: new Date(),
		ts: new Date(),
		open: true,
		source: { type: 'widget' },
	}) as ILivechatRoom;

const getCannedResponseLookup = () => {
	const queryClient = new QueryClient();
	queryClient.setQueryData(cannedResponsesQueryKeys.all, [
		{ _id: 'cr-1', shortcut: 'foo[bar]', text: 'Literal bracket response' },
		{ _id: 'cr-2', shortcut: 'a(b)+c', text: 'Literal parens and plus response' },
		{ _id: 'cr-3', shortcut: 'hello', text: 'Hello there!' },
		{ _id: 'cr-4', shortcut: 'foo\\bar', text: 'Literal backslash response' },
	]);

	const room = createOmnichannelRoom();

	const wrapper = ({ children }: { children: ReactNode }) => {
		const AppWrapper = mockAppRoot()
			.withQueryClient(queryClient)
			.withSetting('Canned_Responses_Enable', true)
			.withSetting('UI_Use_Real_Name', false)
			.withJohnDoe()
			.build();

		return (
			<AppWrapper>
				<ComposerPopupProvider room={room}>{children}</ComposerPopupProvider>
			</AppWrapper>
		);
	};

	const { result } = renderHook(() => useComposerPopupOptions(), { wrapper });
	const option = result.current.find((item) => item.trigger === '!');
	if (!option?.getItemsFromLocal) {
		throw new Error('Expected canned responses popup option with getItemsFromLocal to be registered');
	}
	return option.getItemsFromLocal;
};

describe('ComposerPopupProvider canned responses filter', () => {
	it('should escape regex special characters instead of throwing SyntaxError', async () => {
		const getItemsFromLocal = getCannedResponseLookup();

		const bracketResults = await getItemsFromLocal('[');
		expect(bracketResults).toEqual([{ _id: 'cr-1', shortcut: 'foo[bar]', text: 'Literal bracket response' }]);

		const parensPlusResults = await getItemsFromLocal('a(b)+');
		expect(parensPlusResults).toEqual([{ _id: 'cr-2', shortcut: 'a(b)+c', text: 'Literal parens and plus response' }]);

		const backslashResults = await getItemsFromLocal('\\');
		expect(backslashResults).toEqual([{ _id: 'cr-4', shortcut: 'foo\\bar', text: 'Literal backslash response' }]);
	});

	it('should return all canned responses for an empty filter', async () => {
		const getItemsFromLocal = getCannedResponseLookup();

		const results = await getItemsFromLocal('');
		expect(results).toHaveLength(4);
	});

	it('should match canned responses case-insensitively', async () => {
		const getItemsFromLocal = getCannedResponseLookup();

		const results = await getItemsFromLocal('HELLO');
		expect(results).toEqual([{ _id: 'cr-3', shortcut: 'hello', text: 'Hello there!' }]);
	});
});
