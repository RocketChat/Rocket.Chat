import type { IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import type { ChatAPI } from '../../../lib/chats/ChatAPI';
import { emoji } from '../../../lib/emoji';
import { useComposerBoxPopup } from '../composer/hooks/useComposerBoxPopup';
import { ChatContext } from '../contexts/ChatContext';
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

const renderPopupHook = (getText: () => string, replaceText: jest.Mock = jest.fn()) => {
	const Wrapper = mockAppRoot().withUserPreference('useEmojis', true).build();
	const chat = {
		composer: {
			substring: (start: number, end?: number) => getText().substring(start, end),
			replaceText,
			get selection() {
				const length = getText().length;
				return { start: length, end: length };
			},
		},
	} as unknown as ChatAPI;

	return renderHook(
		() => {
			const options = useComposerPopupOptions();
			return useComposerBoxPopup(options);
		},
		{
			wrapper: ({ children }) => (
				<Wrapper>
					<ChatContext.Provider value={chat}>
						<ComposerPopupProvider room={room}>{children}</ComposerPopupProvider>
					</ChatContext.Provider>
				</Wrapper>
			),
		},
	);
};

beforeEach(() => {
	emoji.list = {
		':fleur-de-lis:': { emojiPackage: 'native', unicode: '⚜️' },
		':non-potable_water:': { emojiPackage: 'native', unicode: '🚱' },
		':-1:': { emojiPackage: 'native', unicode: '👎' },
		':-1_tone1:': { emojiPackage: 'native', unicode: '👎🏻' },
		':+1:': { emojiPackage: 'native', unicode: '👍' },
		':smile:': { emojiPackage: 'native', unicode: '😄' },
		':smiley:': { emojiPackage: 'native', unicode: '😃' },
		':smirk:': { emojiPackage: 'native', unicode: '😏' },
		':cool-dog:': { emojiPackage: 'emojiCustom', name: 'cool-dog' },
		':-dog:': { emojiPackage: 'emojiCustom', name: '-dog' },
		':-aa:': { emojiPackage: 'emojiCustom', name: '-aa' },
		':-alias:': { emojiPackage: 'emojiCustom', aliasOf: 'cool-dog' },
	} as unknown as typeof emoji.list;
});

afterEach(() => {
	emoji.list = originalEmojiList;
	localStorage.clear();
});

describe('ComposerPopupProvider emoji autocomplete', () => {
	it('should not open for ASCII emoticons when no matching hyphen-leading shortcode exists', () => {
		emoji.list = {
			':fleur-de-lis:': { emojiPackage: 'native', unicode: '⚜️' },
			':non-potable_water:': { emojiPackage: 'native', unicode: '🚱' },
			':-1:': { emojiPackage: 'native', unicode: '👎' },
			':cool-dog:': { emojiPackage: 'emojiCustom', name: 'cool-dog' },
		} as unknown as typeof emoji.list;

		const { result } = renderWithMockAppRoot();
		const emojiPopup = result.current.find((option) => option.trigger === ':');

		expect(emojiPopup?.shouldOpen).toBeDefined();

		for (const filter of [
			'-',
			'-D',
			'-d',
			'-DD',
			'-DDD',
			'-dd',
			'-D)',
			'-P',
			'-p',
			'-PP',
			'-pp',
			'-)',
			'-))',
			'-(',
			'-((',
			'-O',
			'-/',
			'--',
			'---',
			'-):',
			'-:',
		]) {
			expect(emojiPopup?.shouldOpen?.(filter)).toBe(false);
		}
	});

	it('should open for :-1, repeated-letter, and mixed-case hyphen-leading custom emojis', () => {
		const { result } = renderWithMockAppRoot();
		const emojiPopup = result.current.find((option) => option.trigger === ':');

		for (const filter of [
			'-1',
			'-1_tone1',
			'+1',
			'fleur',
			'de-lis',
			'non-potable',
			'-do',
			'-Do',
			'-DO',
			'-dog',
			'-Dog',
			'-DOG',
			'-dog:',
			'-Dog:',
			'-DOG:',
			'-aa',
			'-AA',
			'-aa:',
			'-alias',
			'-d',
			'-D',
		]) {
			expect(emojiPopup?.shouldOpen?.(filter)).toBe(true);
		}

		for (const filter of ['-', '-DD', '-PP', '-P', '-p', '-)', '-(', '-O', '-/', '--', '---', '-):', '-:']) {
			expect(emojiPopup?.shouldOpen?.(filter)).toBe(false);
		}
	});

	it('should gate popup opening via useComposerBoxPopup and handle dynamic custom emoji updates without backtracking', () => {
		let text = '';
		const { result } = renderPopupHook(() => text);
		const node = document.createElement('textarea');
		let cleanup: (() => void) | void;

		act(() => {
			cleanup = result.current.callbackRef(node);
		});

		const updateText = (next: string) => {
			text = next;
			act(() => {
				node.dispatchEvent(new Event('input'));
			});
		};

		try {
			for (const input of ['hello :-P', 'hello :-DD', ' :-', ':-)', ':-(']) {
				updateText(input);
				expect(result.current.option).toBeUndefined();
			}

			for (const [input, expectedFilter] of [
				[':-1', '-1'],
				['hello :-aa', '-aa'],
				[':-AA', '-AA'],
				[':-dog', '-dog'],
				[':-Dog', '-Dog'],
				['hello :-DOG', '-DOG'],
				[':-dog:', '-dog:'],
				[':fleur', 'fleur'],
			] as const) {
				updateText(input);
				expect(result.current.option?.trigger).toBe(':');
				expect(result.current.filter).toBe(expectedFilter);
			}

			// Dynamically registered custom emoji should open immediately without re-creating popup options
			emoji.list[':-new:'] = { emojiPackage: 'emojiCustom', name: '-new' } as unknown as (typeof emoji.list)[string];
			updateText(':-new');
			expect(result.current.option?.trigger).toBe(':');
			expect(result.current.filter).toBe('-new');

			// Long pasted tokens (8k and 16k chars) with trailing space should fail fast without quadratic backtracking
			for (const length of [8000, 16000]) {
				const start = Date.now();
				updateText(`:-ab${'c'.repeat(length)} `);
				expect(result.current.option).toBeUndefined();
				expect(Date.now() - start).toBeLessThan(200);
			}
		} finally {
			act(() => {
				cleanup?.();
			});
		}
	});

	it('should not return mid-word hyphen matches for :- emoticon filters', async () => {
		const { result } = renderWithMockAppRoot();
		const emojiPopup = result.current.find((option) => option.trigger === ':');
		const reactionPopup = result.current.find((option) => option.trigger === '\\+:');

		for (const filter of ['-P', '-p']) {
			await expect(emojiPopup?.getItemsFromLocal?.(filter)).resolves.toEqual([]);
			await expect(reactionPopup?.getItemsFromLocal?.(filter)).resolves.toEqual([]);
		}

		for (const filter of ['-D', '-d']) {
			const emojiItems = await emojiPopup?.getItemsFromLocal?.(filter);
			const reactionItems = await reactionPopup?.getItemsFromLocal?.(filter);

			expect(emojiItems?.map((item) => item._id)).toEqual([':-dog:']);
			expect(reactionItems?.map((item) => item._id)).toEqual([':-dog:']);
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

		const leadingHyphenDog = await emojiPopup?.getItemsFromLocal?.('-dog');
		expect(leadingHyphenDog?.map((item) => item._id)).toEqual([':-dog:']);

		const leadingHyphenDogMixed = await emojiPopup?.getItemsFromLocal?.('-Dog');
		expect(leadingHyphenDogMixed?.map((item) => item._id)).toEqual([':-dog:']);

		const leadingHyphenDogUpper = await emojiPopup?.getItemsFromLocal?.('-DOG');
		expect(leadingHyphenDogUpper?.map((item) => item._id)).toEqual([':-dog:']);

		const leadingHyphenDogClosed = await emojiPopup?.getItemsFromLocal?.('-dog:');
		expect(leadingHyphenDogClosed?.map((item) => item._id)).toEqual([':-dog:']);

		const leadingHyphenAA = await emojiPopup?.getItemsFromLocal?.('-aa');
		expect(leadingHyphenAA?.map((item) => item._id)).toEqual([':-aa:']);

		const leadingHyphenAlias = await emojiPopup?.getItemsFromLocal?.('-alias');
		expect(leadingHyphenAlias?.map((item) => item._id)).toEqual([':-alias:']);
	});

	it('should not accept an emoji suggestion on Enter without explicit navigation, while supporting Arrow keys and Tab', async () => {
		let text = '';
		const replaceText = jest.fn();
		const { result } = renderPopupHook(() => text, replaceText);
		const node = document.createElement('textarea');
		let cleanup: (() => void) | void;

		act(() => {
			cleanup = result.current.callbackRef(node);
		});

		const dispatchKey = (key: string, which: number, extra: Partial<KeyboardEventInit> = {}) => {
			const event = new KeyboardEvent('keydown', { key, which, keyCode: which, cancelable: true, ...extra });
			act(() => {
				node.dispatchEvent(event);
			});
			return event;
		};

		const dispatchKeyUp = (key: string, which: number) => {
			act(() => {
				node.dispatchEvent(new KeyboardEvent('keyup', { key, which, keyCode: which, cancelable: true }));
			});
		};

		const typeText = async (next: string) => {
			text = next;
			act(() => {
				node.dispatchEvent(new Event('input'));
			});
			await waitFor(() => {
				expect(result.current.option?.trigger).toBe(':');
				expect(result.current.items?.[0]?.isSuccess).toBe(true);
			});
		};

		try {
			// Scenario A: Enter without explicit navigation must pass through to send the message
			await typeText(':smi');
			expect(result.current.focused).toBeUndefined();
			const enterWithoutNav = dispatchKey('Enter', 13);
			expect(enterWithoutNav.defaultPrevented).toBe(false);
			expect(replaceText).not.toHaveBeenCalled();

			// Scenario D: Shift+Enter must pass through to insert a newline
			const shiftEnterWithoutNav = dispatchKey('Enter', 13, { shiftKey: true });
			expect(shiftEnterWithoutNav.defaultPrevented).toBe(false);
			expect(replaceText).not.toHaveBeenCalled();

			// Scenario B1: ArrowDown twice then Enter inserts the second suggestion (and keyup does not clear selection)
			const arrowDown1 = dispatchKey('ArrowDown', 40);
			dispatchKeyUp('ArrowDown', 40);
			expect(arrowDown1.defaultPrevented).toBe(true);
			expect(result.current.focused?._id).toBe(':smile:');

			dispatchKey('ArrowDown', 40);
			dispatchKeyUp('ArrowDown', 40);
			expect(result.current.focused?._id).toBe(':smiley:');

			// Shift+Enter should still pass through even with an item focused
			const shiftEnterWithNav = dispatchKey('Enter', 13, { shiftKey: true });
			expect(shiftEnterWithNav.defaultPrevented).toBe(false);
			expect(replaceText).not.toHaveBeenCalled();

			const enterWithNav = dispatchKey('Enter', 13);
			expect(enterWithNav.defaultPrevented).toBe(true);
			expect(replaceText).toHaveBeenCalledWith('😃 ', { start: 0, end: 4 });
			replaceText.mockClear();

			// Scenario B2: ArrowUp from unfocused wraps to the last suggestion, then Enter inserts it
			await typeText(':smi');
			expect(result.current.focused).toBeUndefined();
			const arrowUp = dispatchKey('ArrowUp', 38);
			dispatchKeyUp('ArrowUp', 38);
			expect(arrowUp.defaultPrevented).toBe(true);
			expect(result.current.focused?._id).toBe(':smirk:');

			const enterAfterArrowUp = dispatchKey('Enter', 13);
			expect(enterAfterArrowUp.defaultPrevented).toBe(true);
			expect(replaceText).toHaveBeenCalledWith('😏 ', { start: 0, end: 4 });
			replaceText.mockClear();

			// Changing the filter after ArrowDown clears selection so Enter sends instead of inserting an old pick
			await typeText(':smi');
			dispatchKey('ArrowDown', 40);
			dispatchKeyUp('ArrowDown', 40);
			expect(result.current.focused?._id).toBe(':smile:');
			await typeText(':smil');
			expect(result.current.focused).toBeUndefined();
			const enterAfterFilterChange = dispatchKey('Enter', 13);
			expect(enterAfterFilterChange.defaultPrevented).toBe(false);
			expect(replaceText).not.toHaveBeenCalled();

			// Scenario C: Tab without navigation inserts the first suggestion
			const tabWithoutNav = dispatchKey('Tab', 9);
			expect(tabWithoutNav.defaultPrevented).toBe(true);
			expect(replaceText).toHaveBeenCalledWith('😄 ', { start: 0, end: 5 });
		} finally {
			act(() => {
				cleanup?.();
			});
		}
	});
});
