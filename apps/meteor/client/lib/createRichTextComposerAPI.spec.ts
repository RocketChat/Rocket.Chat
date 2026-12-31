import { createRichTextComposerAPI } from './createRichTextComposerAPI';
import { formattingButtons } from './messageBoxFormatting';
import { getSelectionRange, setSelectionRange } from './selectionRange';
import { ORDERED_LINE_PREFIX, UNORDERED_LINE_PREFIX, toggleLinePrefix } from './toggleLinePrefix';

jest.mock('./chats/uploads', () => ({
	createUploadsAPI: jest.fn(() => ({})),
}));

let innerTextDescriptor: PropertyDescriptor | undefined;
let originalExecCommand: typeof document.execCommand | undefined;

beforeAll(() => {
	innerTextDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText');
	Object.defineProperty(HTMLElement.prototype, 'innerText', {
		configurable: true,
		get() {
			return this.textContent ?? '';
		},
		set(value: string) {
			this.textContent = value;
		},
	});
	originalExecCommand = (document as unknown as { execCommand?: typeof document.execCommand }).execCommand;
	(document as unknown as { execCommand: () => boolean }).execCommand = () => false;
});

afterAll(() => {
	if (innerTextDescriptor) {
		Object.defineProperty(HTMLElement.prototype, 'innerText', innerTextDescriptor);
	} else {
		delete (HTMLElement.prototype as unknown as { innerText?: unknown }).innerText;
	}

	if (originalExecCommand) {
		(document as unknown as { execCommand: typeof document.execCommand }).execCommand = originalExecCommand;
	} else {
		delete (document as unknown as { execCommand?: unknown }).execCommand;
	}
});

const stripLineEnd = (text: string | null): string => (text ?? '').replace(/\n$/, '');

const composers: ReturnType<typeof createRichTextComposerAPI>[] = [];

const makeComposer = (...args: Parameters<typeof createRichTextComposerAPI>) => {
	const composer = createRichTextComposerAPI(...args);
	composers.push(composer);
	return composer;
};

afterEach(() => {
	composers.splice(0).forEach((composer) => composer.release());
	window.getSelection()?.removeAllRanges();
	document.body.innerHTML = '';
});

const setupComposer = (initialValue: string, cursor: { start: number; end: number }) => {
	const input = document.createElement('div');
	input.contentEditable = 'true';
	document.body.appendChild(input);

	const composer = makeComposer(input, jest.fn(), jest.fn(), '', Number.MAX_SAFE_INTEGER, {}, { current: null }, { rid: 'GENERAL' });

	input.textContent = initialValue;
	setSelectionRange(input, cursor.start, cursor.end);

	return { composer, input };
};

describe('RichText Composer API - replaceText', () => {
	it('places the caret after a full emoji shortcode instead of one character in', () => {
		const { composer, input } = setupComposer(':smi', { start: 4, end: 4 });

		composer.replaceText(':smile:', { start: 0, end: 4 });

		expect(input.textContent).toBe(':smile:');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 7, selectionEnd: 7 });
	});

	it('places the caret after a mention inserted at the start', () => {
		const { composer, input } = setupComposer('@jhello', { start: 2, end: 2 });

		composer.replaceText('@john ', { start: 0, end: 2 });

		expect(stripLineEnd(input.textContent)).toBe('@john hello');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 6, selectionEnd: 6 });
	});

	it('renders multi-line markup instead of leaving it raw until the next keystroke', () => {
		const { composer, input } = setupComposer('one\ntwo', { start: 0, end: 0 });

		composer.replaceText('- one\n- two', { start: 0, end: 7 });

		expect(stripLineEnd(input.innerText)).toBe('- one\n- two');
		expect(Array.from(input.querySelectorAll('span[style]')).map((span) => span.textContent)).toEqual(['- ', '- ']);
	});

	it('places the caret after a mention inserted in the middle', () => {
		const { composer, input } = setupComposer('hi @jthere', { start: 5, end: 5 });

		composer.replaceText('@john ', { start: 3, end: 5 });

		expect(stripLineEnd(input.textContent)).toBe('hi @john there');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 9, selectionEnd: 9 });
	});

	it('leaves the caret after the replacement when the user had text selected', () => {
		const { composer, input } = setupComposer('one\ntwo', { start: 0, end: 7 });

		composer.replaceText('- one\n- two', { start: 0, end: 7 });

		expect(getSelectionRange(input)).toEqual({ selectionStart: 11, selectionEnd: 11 });
	});
});

describe('RichText Composer API - toggleLinePrefix', () => {
	it.each([
		['bullets', UNORDERED_LINE_PREFIX, '- one\n- two'],
		['numbers', ORDERED_LINE_PREFIX, '1. one\n2. two'],
	])('applies %s to every selected line and leaves the caret at the end of the block', (_label, prefix, expected) => {
		const { composer, input } = setupComposer('one\ntwo', { start: 0, end: 7 });

		toggleLinePrefix(composer, prefix);

		expect(stripLineEnd(input.innerText)).toBe(expected);
		expect(getSelectionRange(input)).toEqual({ selectionStart: expected.length, selectionEnd: expected.length });
	});

	it('does not leave the caret inside the marker when the selection starts mid-line', () => {
		const { composer, input } = setupComposer('one\ntwo\nthree', { start: 1, end: 9 });

		toggleLinePrefix(composer, UNORDERED_LINE_PREFIX);

		expect(stripLineEnd(input.innerText)).toBe('- one\n- two\n- three');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 19, selectionEnd: 19 });
	});

	it('keeps typing inside the list instead of sending it to the top of the composer', () => {
		const { composer, input } = setupComposer('one\ntwo', { start: 0, end: 7 });

		toggleLinePrefix(composer, UNORDERED_LINE_PREFIX);
		composer.insertText('X');

		expect(stripLineEnd(input.innerText)).toBe('- one\n- twoX');
	});

	it('strips the markers and leaves the caret at the end when toggling off', () => {
		const { composer, input } = setupComposer('- one\n- two', { start: 0, end: 11 });

		toggleLinePrefix(composer, UNORDERED_LINE_PREFIX);

		expect(stripLineEnd(input.innerText)).toBe('one\ntwo');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 7, selectionEnd: 7 });
	});
});

describe('RichText Composer API - insertNewLine', () => {
	it.each([
		['carries the bullet onto the new line', '- one', '- one\n- '],
		['carries the next number onto the new line', '1. one', '1. one\n2. '],
	])('%s', (_label, initial, expected) => {
		const { composer, input } = setupComposer(initial, { start: initial.length, end: initial.length });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe(expected);
	});

	it('inserts a bare newline outside a list', () => {
		const { composer, input } = setupComposer('hello', { start: 5, end: 5 });

		composer.insertNewLine();

		expect(input.innerText).toBe('hello\n');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 6, selectionEnd: 6 });
	});

	it('leaves the caret after the inserted marker', () => {
		const { composer, input } = setupComposer('- one', { start: 5, end: 5 });

		composer.insertNewLine();

		expect(getSelectionRange(input)).toEqual({ selectionStart: 8, selectionEnd: 8 });
	});

	it('leaves the list when the item holds only a marker', () => {
		const { composer, input } = setupComposer('- one\n- ', { start: 8, end: 8 });

		composer.insertNewLine();

		expect(input.innerText).toBe('- one\n');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 6, selectionEnd: 6 });
	});

	it('leaves the list when a numbered item holds only a marker', () => {
		const { composer, input } = setupComposer('1. one\n2. ', { start: 10, end: 10 });

		composer.insertNewLine();

		expect(input.innerText).toBe('1. one\n');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 7, selectionEnd: 7 });
	});

	it('empties the composer when the only line is a bare marker', () => {
		const { composer, input } = setupComposer('- ', { start: 2, end: 2 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('');
	});

	it('pushes a bare marker down instead of deleting it when the caret sits before it', () => {
		const { composer, input } = setupComposer('- ', { start: 0, end: 0 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('\n- ');
	});

	it('keeps a bare marker on a later line when the caret sits at its start', () => {
		const { composer, input } = setupComposer('- one\n- ', { start: 6, end: 6 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('- one\n\n- ');
	});

	it('continues rather than leaves when content sits after the caret', () => {
		const { composer, input } = setupComposer('- text', { start: 2, end: 2 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('- \n- text');
	});

	it('continues the list from the line the caret sits on', () => {
		const { composer, input } = setupComposer('intro\n- one', { start: 11, end: 11 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('intro\n- one\n- ');
	});

	it('replaces the selected text instead of only dropping a bare marker', () => {
		const { composer, input } = setupComposer('- \nabc', { start: 0, end: 6 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('');
	});

	it('replaces a selection that spans a bare marker mid-list', () => {
		const { composer, input } = setupComposer('- one\n- \n- three', { start: 6, end: 16 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('- one\n');
	});

	it('continues the list from the selection start when text is selected', () => {
		const { composer, input } = setupComposer('- one two', { start: 6, end: 9 });

		composer.insertNewLine();

		expect(stripLineEnd(input.innerText)).toBe('- one \n- ');
	});
});

describe('RichText Composer API - insertText', () => {
	it('inserts into an empty composer instead of doing nothing', () => {
		const { composer, input } = setupComposer('', { start: 0, end: 0 });

		composer.insertText(' :smile: ');

		expect(input.textContent).toBe(' :smile: ');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 9, selectionEnd: 9 });
	});

	it('inserts into a composer holding only the placeholder <br>', () => {
		const input = document.createElement('div');
		input.contentEditable = 'true';
		document.body.appendChild(input);
		const composer = makeComposer(input, jest.fn(), jest.fn(), '', Number.MAX_SAFE_INTEGER, {}, { current: null }, { rid: 'GENERAL' });

		input.innerHTML = '<br>';
		expect(input.firstChild?.nodeName).toBe('BR');

		composer.insertText('hi');

		expect(input.textContent).toBe('hi\n');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 2, selectionEnd: 2 });
	});

	it('inserts at the caret in the middle of existing text', () => {
		const { composer, input } = setupComposer('ac', { start: 1, end: 1 });

		composer.insertText('b');

		expect(input.textContent).toBe('abc\n');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 2, selectionEnd: 2 });
	});

	it('replaces the selected text and leaves a collapsed caret after the inserted text', () => {
		const { composer, input } = setupComposer('this is a test message', { start: 10, end: 14 });

		composer.insertText('hello');

		expect(stripLineEnd(input.textContent)).toBe('this is a hello message');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 15, selectionEnd: 15 });
	});

	it('renders the markup instead of leaving it raw until the next keystroke', () => {
		const { composer, input } = setupComposer('', { start: 0, end: 0 });

		composer.insertText('*bold*');

		expect(input.querySelector('strong')).not.toBeNull();
		expect(input.textContent).toBe('*bold*\n');
	});

	it('keeps the surrounding markup rendered when inserting at the end', () => {
		const { composer, input } = setupComposer('*bold*', { start: 6, end: 6 });

		composer.insertText(' 😄');

		expect(input.querySelector('strong')).not.toBeNull();
		expect(input.textContent).toBe('*bold* 😄\n');
	});

	it('appends on the same line when the composer is blurred by the emoji picker', () => {
		const { composer, input } = setupComposer('', { start: 0, end: 0 });

		composer.setText('sd');
		composer.setCursorToEnd();
		window.getSelection()?.removeAllRanges();

		composer.insertText(' 😃 ');

		expect(stripLineEnd(input.textContent)).toBe('sd 😃 ');
	});

	it('still inserts when execCommand reports success but changes nothing', () => {
		const { execCommand } = document as unknown as { execCommand: () => boolean };
		(document as unknown as { execCommand: () => boolean }).execCommand = () => true;

		try {
			const { composer, input } = setupComposer('', { start: 0, end: 0 });

			composer.insertText(' :tada: ');

			expect(input.textContent).toBe(' :tada: ');
			expect(getSelectionRange(input)).toEqual({ selectionStart: 8, selectionEnd: 8 });
		} finally {
			(document as unknown as { execCommand: () => boolean }).execCommand = execCommand;
		}
	});
});

describe('RichText Composer API - setCursorToEnd', () => {
	it('parks the caret before the newline the paragraph renderer appends', () => {
		const { composer, input } = setupComposer('', { start: 0, end: 0 });

		composer.setText('sd');
		composer.setCursorToEnd();

		expect(getSelectionRange(input)).toEqual({ selectionStart: 2, selectionEnd: 2 });
	});

	it('keeps typing after opening an edit on the original line', () => {
		const { composer, input } = setupComposer('', { start: 0, end: 0 });

		composer.setText('sd');
		composer.setCursorToEnd();
		composer.insertText('x');

		expect(stripLineEnd(input.textContent)).toBe('sdx');
	});
});

describe('RichText Composer API - draft restore', () => {
	it('keeps a cleared draft until switching threads', () => {
		const { composer, input } = setupComposer('Room draft', { start: 0, end: 0 });
		composer.clear();
		composer.release();

		const attach = (draft: string, tmid?: string) =>
			makeComposer(input, jest.fn(), jest.fn(), draft, Number.MAX_SAFE_INTEGER, {}, { current: null }, { rid: 'GENERAL', tmid });

		const refreshed = attach('Room draft');
		expect(refreshed.text).toBe('');
		refreshed.release();

		expect(attach('Thread draft', 'thread').text).toBe('Thread draft');
	});

	it('renders the restored draft markup without waiting for a keystroke', () => {
		const input = document.createElement('div');
		input.contentEditable = 'true';
		document.body.appendChild(input);

		makeComposer(input, jest.fn(), jest.fn(), '*bold*', Number.MAX_SAFE_INTEGER, {}, { current: null }, { rid: 'GENERAL' });

		expect(input.querySelector('strong')).not.toBeNull();
		expect(input.textContent).toBe('*bold*\n');
	});

	it('leaves the composer empty when there is no draft', () => {
		const input = document.createElement('div');
		input.contentEditable = 'true';
		document.body.appendChild(input);

		const composer = makeComposer(input, jest.fn(), jest.fn(), '', Number.MAX_SAFE_INTEGER, {}, { current: null }, { rid: 'GENERAL' });

		expect(input.textContent).toBe('');
		expect(composer.text).toBe('');
	});
});

describe('RichText Composer API - text', () => {
	it('does not expose the trailing newline the renderer appends', () => {
		const input = document.createElement('div');
		input.contentEditable = 'true';
		document.body.appendChild(input);

		const composer = makeComposer(
			input,
			jest.fn(),
			jest.fn(),
			'edited *message*',
			Number.MAX_SAFE_INTEGER,
			{},
			{ current: null },
			{
				rid: 'GENERAL',
			},
		);

		expect(input.textContent).toBe('edited *message*\n');
		expect(composer.text).toBe('edited *message*');
	});

	it('keeps inner newlines', () => {
		const { composer, input } = setupComposer('', { start: 0, end: 0 });

		composer.insertText('first\nsecond');

		expect(input.textContent).toBe('first\nsecond\n');
		expect(composer.text).toBe('first\nsecond');
	});
});

describe('RichText Composer API - wrapSelection', () => {
	it('wraps a selection with the given pattern', () => {
		const { composer, input } = setupComposer('test', { start: 0, end: 4 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toBe('*test*\n');
	});

	it('keeps the closing marker on the same line when the selection includes a trailing newline', () => {
		const { composer, input } = setupComposer('test\n', { start: 0, end: 5 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toBe('*test*\n');
	});

	it('does not pull following-line text into the wrap for the last word of a line', () => {
		const { composer, input } = setupComposer('test\nfoo', { start: 0, end: 5 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toBe('*test*\nfoo\n');
	});

	it('preserves internal newlines and does not duplicate the last character', () => {
		const { composer, input } = setupComposer('foo\nbar', { start: 0, end: 7 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toContain('*foo*\n*bar*');
		expect(input.textContent).not.toContain('bar*r');
	});

	it('unwraps every line when only the text inside a per-line formatted block is selected', () => {
		const { composer, input } = setupComposer('*foo*\n*bar*', { start: 1, end: 10 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toContain('foo\nbar');
		expect(input.textContent).not.toContain('*');
	});

	it('still wraps a multi-line selection as a whole with brackets', () => {
		const { composer, input } = setupComposer('foo\nbar', { start: 0, end: 7 });

		composer.wrapSelection('({{text}})');

		expect(input.textContent).toContain('(foo\nbar)');
	});

	it('unwraps a selection that is already wrapped with the given pattern', () => {
		const { composer, input } = setupComposer('*test*', { start: 1, end: 5 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toBe('test\n');
		expect(getSelectionRange(input)).toEqual({ selectionStart: 0, selectionEnd: 4 });
	});

	it('unwraps a multi-line selection that is already wrapped', () => {
		const { composer, input } = setupComposer('*foo\nbar*', { start: 1, end: 8 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toContain('foo\nbar');
		expect(input.textContent).not.toContain('*');
	});

	it('does not unwrap when only the start marker is present', () => {
		const { composer, input } = setupComposer('*test', { start: 1, end: 5 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toBe('**test*\n');
	});

	it('preserves blank lines (does not collapse consecutive newlines)', () => {
		const { composer, input } = setupComposer('123\n456\n\n789', { start: 0, end: 12 });

		composer.wrapSelection('*{{text}}*');

		expect(input.textContent).toContain('*123*\n*456*\n\n*789*');
		expect(input.textContent).not.toContain('456\n789');
	});
});

describe('RichText Composer API - wrapSelection with the multi-line code pattern', () => {
	const multiLineCodePattern = formattingButtons.reduce<string>(
		(found, button) => (button.label === 'Multi_line_code' && 'pattern' in button ? button.pattern : found),
		'',
	);

	it('renders the wrapped selection as a code block', () => {
		const { composer, input } = setupComposer('first\nsecond', { start: 0, end: 12 });

		composer.wrapSelection(multiLineCodePattern);

		expect(stripLineEnd(input.textContent)).toBe('```\nfirst\nsecond\n```');
		expect(input.querySelectorAll('code')).toHaveLength(1);
		expect(getSelectionRange(input)).toEqual({ selectionStart: 4, selectionEnd: 16 });
	});

	it('unwraps a selection that is already fenced', () => {
		const { composer, input } = setupComposer('```\ncode\n```', { start: 4, end: 8 });

		composer.wrapSelection(multiLineCodePattern);

		expect(stripLineEnd(input.textContent)).toBe('code');
		expect(input.querySelectorAll('code')).toHaveLength(0);
		expect(getSelectionRange(input)).toEqual({ selectionStart: 0, selectionEnd: 4 });
	});
});
