import { Markup } from '@rocket.chat/gazzodown';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import GazzodownText from './GazzodownText';
import { MarkupPreferencesContext } from './MarkupPreferencesProvider';
import { useMessageListHighlights } from './message/list/MessageListContext';

jest.mock('@rocket.chat/ui-client', () => ({
	useFeaturePreview: () => false,
	useEmbeddedLayout: () => false,
}));
jest.mock('@rocket.chat/fuselage-hooks', () => ({
	useLocalStorage: () => ['en', jest.fn()],
}));
jest.mock('./message/list/MessageListContext', () => ({
	useMessageListHighlights: jest.fn(),
	useMessageListShowRealName: jest.fn(() => false),
}));
jest.mock('../lib/utils/fireGlobalEvent', () => ({
	fireGlobalEvent: jest.fn(),
}));
jest.mock('../views/room/hooks/useGoToRoom', () => ({
	useGoToRoom: jest.fn(),
}));

const mockUseMessageListHighlights = useMessageListHighlights as jest.MockedFunction<typeof useMessageListHighlights>;
const wrapper = mockAppRoot().withUserPreference('useEmojis', true).withSetting('UI_Use_Real_Name', false).withJohnDoe();
const regExpSearchWrapper = mockAppRoot().withSetting('Message_AlwaysSearchRegExp', true);

const HighlightTester = ({ text }: { text: string }) => {
	return (
		<Markup
			tokens={[
				{
					type: 'PARAGRAPH',
					value: [{ type: 'PLAIN_TEXT', value: text }],
				},
			]}
		/>
	);
};

describe('GazzodownText highlights', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('should highlight Russian word "тест" in the middle of a sentence', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'тест' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='Это тест сообщения' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		// Expect that the highlighted element wraps exactly "тест"
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^тест$/i);
	});

	it('should highlight Russian word "тест" at the beginning of a sentence', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'тест' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='Тест сообщения' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^тест$/i);
	});

	it('should not highlight "тест" when it is part of a larger word', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'тест' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='Тестирование сообщения' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		expect(screen.queryByTitle('Highlighted_chosen_word')).not.toBeInTheDocument();
	});

	it('should highlight Russian word "тест" at the end of a sentence', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'тест' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='Сообщение тест' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^тест$/i);
	});

	it('should highlight English word "test" regardless of its position', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'test' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='This is a test message' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^test$/i);
	});

	it('should highlight all occurrences of the highlighted word in different positions', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'test' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='test is at the beginning, in the middle test, and at the end test' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		const highlightedElements = screen.getAllByTitle('Highlighted_chosen_word');
		// Expect three separate highlights.
		expect(highlightedElements.length).toBe(3);
		highlightedElements.forEach((el) => {
			expect(el).toHaveTextContent(/^test$/i);
		});
	});

	it('should highlight the highlighted word in a multiline text', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'test' }] as any);

		const multilineText = `First line
Test line
Another line with test
in it.`;

		render(
			<GazzodownText>
				<HighlightTester text={multilineText} />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		const highlightedElements = screen.getAllByTitle('Highlighted_chosen_word');
		// At least two occurrences are expected: one for "Test" (capitalized) and one for "test"
		expect(highlightedElements.length).toBeGreaterThanOrEqual(2);
		// Verify that the highlighted texts match "test" (case-insensitive)
		highlightedElements.forEach((el) => {
			expect(el.textContent).toMatch(/^test$/i);
		});
	});

	it('should highlight highlighted word when surrounded by colons', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'test' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='This is :test: inside colons' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		// The highlighted element should contain only "test"
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^test$/i);
	});

	it('should highlight highlighted word when colon is at the start', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'test' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='This is :test with colon at the start' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		// The highlighted element should contain only "test"
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^test$/i);
	});

	it('should highlight highlighted word when colon is at the end', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'test' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='This is test: with colon at end' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		// The highlighted element should contain only "test"
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^test$/i);
	});

	it('should highlight multiple different highlighted words in the same text', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'test' }, { highlight: 'highlight' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='This test message should highlight the word highlight in multiple places: test and highlight.' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);

		const highlightedElements = screen.getAllByTitle('Highlighted_chosen_word');

		expect(highlightedElements.length).toBe(5);
		const texts = highlightedElements.map((el) => el.textContent?.toLowerCase());
		expect(texts).toEqual(expect.arrayContaining(['test', 'highlight']));
	});

	it('should highlight a word containing special characters like "-", "_", ".", "/", "=", "!", ":', () => {
		// The highlight word includes special characters.
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'te-st_te.st/te=te!st:' }] as any);

		const testText = 'This message contains te-st_te.st/te=te!st: as a highlighted word.';
		render(
			<GazzodownText>
				<HighlightTester text={testText} />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);

		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^te-st_te\.st\/te=te!st:$/i);
	});

	it('should highlight the word in a case-insensitive manner', () => {
		mockUseMessageListHighlights.mockReturnValue([{ highlight: 'Test' }] as any);

		render(
			<GazzodownText>
				<HighlightTester text='This is a test message' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);
		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent(/^test$/i);
	});
});

describe('GazzodownText search text', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		mockUseMessageListHighlights.mockReturnValue(undefined);
	});

	it('should mark regex metacharacters in the search text literally', () => {
		render(
			<GazzodownText searchText='('>
				<HighlightTester text='call foo(bar) now' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);

		expect(screen.getByText('(', { selector: 'mark' })).toBeInTheDocument();
	});

	it('should mark the regular expression matches when the workspace always searches using RegExp', () => {
		render(
			<GazzodownText searchText='hel+o|world'>
				<HighlightTester text='Hellooo world' />
			</GazzodownText>,
			{ wrapper: regExpSearchWrapper.build() },
		);

		expect(screen.getByText('Hello', { selector: 'mark' })).toBeInTheDocument();
		expect(screen.getByText('world', { selector: 'mark' })).toBeInTheDocument();
	});

	it('should keep the message text when the regular expression has its own groups', () => {
		render(
			<GazzodownText searchText='(hel)+o'>
				<section aria-label='message'>
					<HighlightTester text='helo world' />
				</section>
			</GazzodownText>,
			{ wrapper: regExpSearchWrapper.build() },
		);

		expect(screen.getByRole('region', { name: 'message' })).toHaveTextContent(/^helo world$/);
		expect(screen.getByText('helo', { selector: 'mark' })).toBeInTheDocument();
	});

	it('should mark the matches of a /pattern/flags search with its own flags', () => {
		render(
			<GazzodownText searchText='/hel+o/'>
				<HighlightTester text='Hello and hellooo' />
			</GazzodownText>,
			{ wrapper: wrapper.build() },
		);

		expect(screen.getByText('hello', { selector: 'mark' })).toBeInTheDocument();
		expect(screen.queryByText('Hello', { selector: 'mark' })).not.toBeInTheDocument();
	});

	it('should still render the message when the search text is an invalid regular expression', () => {
		render(
			<GazzodownText searchText='('>
				<HighlightTester text='call foo(bar) now' />
			</GazzodownText>,
			{ wrapper: regExpSearchWrapper.build() },
		);

		expect(screen.getByText('call foo(bar) now')).toBeInTheDocument();
	});
});

describe('GazzodownText under a MarkupPreferencesProvider', () => {
	it('uses the preferences the provider resolved instead of its own', () => {
		mockUseMessageListHighlights.mockReturnValue(undefined);
		const highlightRegex = () => /(test)/gi;

		render(
			<MarkupPreferencesContext.Provider
				value={{
					userLanguage: 'en',
					highlightRegex,
					isMobile: false,
					useRealName: false,
					showMentionSymbol: false,
					onUserMentionClick: () => undefined,
					onUserMentionHover: () => undefined,
					onChannelMentionClick: () => () => undefined,
				}}
			>
				<GazzodownText>
					<HighlightTester text='This is a test message' />
				</GazzodownText>
			</MarkupPreferencesContext.Provider>,
			{ wrapper: wrapper.build() },
		);

		expect(screen.getByTitle('Highlighted_chosen_word')).toHaveTextContent('test');
	});
});
