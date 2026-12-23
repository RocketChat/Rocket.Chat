import type { IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { emoji } from '../../../lib/emoji';
import { useComposerPopupOptions } from '../contexts/ComposerPopupContext';
import ComposerPopupProvider from './ComposerPopupProvider';

jest.mock('./hooks/useCannedResponsesQuery', () => ({
	__esModule: true,
	default: jest.fn(),
}));

const room = { _id: 'room-id', t: 'c', name: 'general' } as IRoom;

const originalEmojiList = emoji.list;

const renderWithMockAppRoot = () => {
	const Wrapper = mockAppRoot().withUserPreference('useEmojis', true).build();

	return renderHook(() => useComposerPopupOptions(), {
		wrapper: ({ children }) => (
			<Wrapper>
				<ComposerPopupProvider room={room}>{children}</ComposerPopupProvider>
			</Wrapper>
		),
	});
};

beforeEach(() => {
	emoji.list = {
		':fleur-de-lis:': { emojiPackage: 'native', unicode: '⚜️' },
		':non-potable_water:': { emojiPackage: 'native', unicode: '🚱' },
		':-1:': { emojiPackage: 'native', unicode: '👎' },
		':-1_tone1:': { emojiPackage: 'native', unicode: '👎🏻' },
		':+1:': { emojiPackage: 'native', unicode: '👍' },
		':smiley:': { emojiPackage: 'native', unicode: '😃' },
		':cool-dog:': { emojiPackage: 'emojiCustom', name: 'cool-dog' },
	} as unknown as typeof emoji.list;
});

afterEach(() => {
	emoji.list = originalEmojiList;
	localStorage.clear();
});

describe('ComposerPopupProvider emoji autocomplete', () => {
	it('should not match ASCII emoticons with the emoji popup selector', () => {
		const { result } = renderWithMockAppRoot();
		const emojiPopup = result.current.find((option) => option.trigger === ':');

		expect(emojiPopup?.matchSelectorRegex).toBeDefined();

		for (const input of [':-D', 'hello :-D', ':-d', ':-P', ':-p', ':-)', ':-(', ':-O', ':-', ' :-']) {
			expect(emojiPopup?.matchSelectorRegex?.test(input)).toBe(false);
		}
	});

	it('should keep matching valid emoji shortcodes including :-1', () => {
		const { result } = renderWithMockAppRoot();
		const emojiPopup = result.current.find((option) => option.trigger === ':');

		expect(emojiPopup?.matchSelectorRegex?.exec(':-1')?.slice(1)).toEqual([':', '-1']);
		expect(emojiPopup?.matchSelectorRegex?.exec('hello :-1')?.slice(1)).toEqual([':', '-1']);
		expect(emojiPopup?.matchSelectorRegex?.exec(':-1_tone1')?.slice(1)).toEqual([':', '-1_tone1']);
		expect(emojiPopup?.matchSelectorRegex?.exec(':+1')?.slice(1)).toEqual([':', '+1']);
		expect(emojiPopup?.matchSelectorRegex?.exec(':fleur')?.slice(1)).toEqual([':', 'fleur']);
		expect(emojiPopup?.matchSelectorRegex?.exec(':de-lis')?.slice(1)).toEqual([':', 'de-lis']);
		expect(emojiPopup?.matchSelectorRegex?.exec(':non-potable')?.slice(1)).toEqual([':', 'non-potable']);
	});

	it('should not return mid-word hyphen matches for :- emoticon filters', async () => {
		const { result } = renderWithMockAppRoot();
		const emojiPopup = result.current.find((option) => option.trigger === ':');
		const reactionPopup = result.current.find((option) => option.trigger === '\\+:');

		for (const filter of ['-D', '-d', '-P', '-p']) {
			await expect(emojiPopup?.getItemsFromLocal?.(filter)).resolves.toEqual([]);
			await expect(reactionPopup?.getItemsFromLocal?.(filter)).resolves.toEqual([]);
		}
	});

	it('should keep returning :-1, hyphenated shortcodes, and custom emojis', async () => {
		const { result } = renderWithMockAppRoot();
		const emojiPopup = result.current.find((option) => option.trigger === ':');

		const thumbsDown = await emojiPopup?.getItemsFromLocal?.('-1');
		expect(thumbsDown?.map((item) => item._id)).toEqual([':-1:']);

		const thumbsDownTones = await emojiPopup?.getItemsFromLocal?.('-1_tone');
		expect(thumbsDownTones?.map((item) => item._id)).toEqual([':-1_tone1:']);

		const fleur = await emojiPopup?.getItemsFromLocal?.('fleur');
		expect(fleur?.map((item) => item._id)).toEqual([':fleur-de-lis:']);

		const deLis = await emojiPopup?.getItemsFromLocal?.('de-lis');
		expect(deLis?.map((item) => item._id)).toEqual([':fleur-de-lis:']);

		const potable = await emojiPopup?.getItemsFromLocal?.('potable');
		expect(potable?.map((item) => item._id)).toEqual([':non-potable_water:']);

		const customDog = await emojiPopup?.getItemsFromLocal?.('cool-dog');
		expect(customDog?.map((item) => item._id)).toEqual([':cool-dog:']);
	});
});
