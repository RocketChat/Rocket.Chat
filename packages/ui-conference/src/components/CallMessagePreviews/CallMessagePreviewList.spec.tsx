import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import CallMessagePreviewList from './CallMessagePreviewList.js';
import { ConferenceContext } from '../../context/ConferenceContext.js';
import type { ConferenceNewMessage } from '../../context/definitions.js';
import { buildConferenceContext } from '../../fixtures/storyFixtures.js';
import { MESSAGE_ANNOUNCEMENT_MS, MESSAGE_PREVIEW_VISIBLE_MS } from '../../lib/constants.js';

const ada = { username: 'ada', name: 'Ada Lovelace' };

const message = (_id: string, text: string | undefined = `Message ${_id}`): ConferenceNewMessage => ({ _id, ...ada, text });

const renderPreviews = ({ container, compact = false }: { container?: HTMLElement; compact?: boolean } = {}) => {
	let listener: ((message: ConferenceNewMessage) => void) | undefined;
	const off = jest.fn();
	const onNewMessage = jest.fn((next: (message: ConferenceNewMessage) => void) => {
		listener = next;
		return off;
	});
	const onOpen = jest.fn();
	const onFocusLeave = jest.fn();
	const context = buildConferenceContext({ room: { onNewMessage } });

	const previewsIn = (compact: boolean) => (
		<ConferenceContext.Provider value={context}>
			<CallMessagePreviewList compact={compact} onOpen={onOpen} onFocusLeave={onFocusLeave} />
		</ConferenceContext.Provider>
	);

	const view = render(previewsIn(compact), {
		container,
		wrapper: mockAppRoot().withJohnDoe().withTranslations('en', 'core', { Chat_message_from_name: '{{name}}: {{message}}' }).build(),
	});

	const send = (...messages: ConferenceNewMessage[]) => act(() => messages.forEach((newMessage) => listener?.(newMessage)));

	/** The window crossing into the other layout. */
	const relayout = (compact: boolean) => view.rerender(previewsIn(compact));

	return { ...view, send, relayout, onOpen, onFocusLeave, off };
};

const previews = () => screen.queryAllByRole('button', { name: /^ada: / });

/** The open buttons' names, which read the whole message. */
const previewed = () => previews().map((preview) => preview.getAttribute('aria-label'));

const dismissButtons = () => screen.getAllByRole('button', { name: 'Dismiss_message_from_name' });

// jsdom shows no focus as visible; browsers show the focus a key moved, and keep showing it when a script moves it on.
let keyPressedLast = false;
let focusVisible: EventTarget | null = null;
document.addEventListener(
	'keydown',
	() => {
		keyPressedLast = true;
	},
	true,
);
document.addEventListener(
	'pointerdown',
	() => {
		keyPressedLast = false;
	},
	true,
);
document.addEventListener(
	'focusin',
	(event) => {
		focusVisible = keyPressedLast ? event.target : null;
	},
	true,
);
const { matches } = Element.prototype;
jest.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selectors: string) {
	return selectors === ':focus-visible' ? this === focusVisible : matches.call(this, selectors);
});

beforeEach(() => {
	keyPressedLast = false;
	focusVisible = null;
	jest.useFakeTimers();
});

afterEach(() => {
	jest.useRealTimers();
});

it('previews each new message with who sent it and what it says', () => {
	const { send } = renderPreviews();

	send(message('1', 'Can everyone see my screen?'));

	const preview = within(screen.getByRole('list', { name: 'New_messages' })).getByRole('listitem');
	expect(within(preview).getByRole('button', { name: 'ada: Can everyone see my screen?' })).toHaveTextContent('ada');
	expect(preview).toHaveTextContent('Can everyone see my screen?');
});

// Announced from outside the list: a live region around the buttons reads them out with every message.
it('announces each new message without its buttons', () => {
	const { send } = renderPreviews();

	send(message('1', 'Can everyone see my screen?'));

	expect(screen.getByRole('log')).toHaveTextContent('ada: Can everyone see my screen?');
	expect(within(screen.getByRole('log')).queryByRole('button')).not.toBeInTheDocument();
});

// What stays in the log can be read again later, when the message may have been edited or deleted.
it('forgets an announced message after a while', () => {
	const { send } = renderPreviews();

	send(message('1'));
	act(() => jest.advanceTimersByTime(MESSAGE_ANNOUNCEMENT_MS));

	expect(screen.getByRole('log')).toBeEmptyDOMElement();
});

// An empty list would still be read out as one.
it('shows no list while there is nothing to preview', () => {
	const { send } = renderPreviews();

	expect(screen.queryByRole('list')).not.toBeInTheDocument();

	send(message('1'));
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS));

	expect(screen.queryByRole('list')).not.toBeInTheDocument();
});

it('says an encrypted message cannot be previewed', () => {
	const { send } = renderPreviews();

	send({ _id: '1', ...ada });

	expect(screen.getByRole('listitem')).toHaveTextContent('Encrypted_message_preview_unavailable');
});

// A burst would otherwise stack down over the call.
it('keeps only the most recent previews', () => {
	const { send } = renderPreviews();

	send(message('1'), message('2'), message('3'), message('4'));

	expect(previewed()).toEqual(['ada: Message 2', 'ada: Message 3', 'ada: Message 4']);
});

it('takes a preview down after a while', () => {
	const { send } = renderPreviews();

	send(message('1'));
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS));

	expect(previews()).toHaveLength(0);
});

// Hovering one holds them all: another leaving would move the one under the pointer away from it.
it('keeps every preview up while the pointer is over one', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'), message('2'));
	await user.hover(previews()[1]);
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS * 2));

	expect(previews()).toHaveLength(2);

	await user.unhover(previews()[1]);
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS));

	expect(previews()).toHaveLength(0);
});

// Someone tabbing to it has to be able to reach it before it goes.
it('keeps the previews up while one has focus', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'));
	await user.tab();
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS * 2));

	expect(previews()).toHaveLength(1);

	await user.tab();
	await user.tab();
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS));

	expect(previews()).toHaveLength(0);
});

// A click leaves the focus behind, in the next preview once it dismisses one, and that must not keep them up.
it('lets the previews go once the pointer that dismissed one leaves', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'), message('2'));
	await user.click(dismissButtons()[0]);
	await user.hover(previews()[0]);
	await user.unhover(previews()[0]);
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS));

	expect(previews()).toHaveLength(0);
});

// A preview removed from under the pointer is never left by it, and would hold back every message after it.
it('shows the next message after the only preview is dismissed with the pointer', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'));
	await user.click(dismissButtons()[0]);
	send(message('2'));

	expect(previewed()).toEqual(['ada: Message 2']);
});

it('holds nothing back after one of several previews is dismissed with the pointer', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'), message('2'));
	await user.click(dismissButtons()[1]);
	send(message('3'));

	expect(previewed()).toEqual(['ada: Message 1', 'ada: Message 3']);

	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS));

	expect(previews()).toHaveLength(0);
});

// The focus leaves with the preview and not every browser says so, which would hold back every message after it.
it('shows the next message after the last preview is dismissed from the keyboard', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'));
	await user.tab();
	await user.tab();
	await user.keyboard('{Enter}');
	send(message('2'));

	expect(previewed()).toEqual(['ada: Message 2']);
});

// Focus a click left behind goes on to a preview that stays, not to the page, when newer messages push its preview out.
it('moves the focus on when newer messages push out the preview that has it', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'), message('2'), message('3'));
	await user.click(dismissButtons()[0]);
	await user.hover(previews()[0]);
	await user.unhover(previews()[0]);

	expect(previews()[0]).toHaveFocus();

	send(message('4'), message('5'));

	expect(previewed()).toEqual(['ada: Message 3', 'ada: Message 4', 'ada: Message 5']);
	expect(previews()[0]).toHaveFocus();
});

// Each one moving the focus on to the next would leave it on a preview that is leaving too.
it('hands focus back when the previews that have it leave together', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send, onFocusLeave } = renderPreviews();

	send(message('1'), message('2'), message('3'));
	await user.click(dismissButtons()[0]);
	await user.hover(previews()[0]);
	await user.unhover(previews()[0]);

	expect(previews()[0]).toHaveFocus();

	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS));

	expect(previews()).toHaveLength(0);
	expect(onFocusLeave).toHaveBeenCalledTimes(1);
});

// The one being read or about to be pressed must not be swapped for another under the pointer.
it('replaces nothing while the previews are held', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'), message('2'), message('3'));
	await user.hover(previews()[0]);
	send(message('4'));

	expect(previewed()).toEqual(['ada: Message 1', 'ada: Message 2', 'ada: Message 3']);

	await user.unhover(previews()[0]);

	expect(previewed()).toEqual(['ada: Message 2', 'ada: Message 3', 'ada: Message 4']);
});

it('dismisses a preview on request', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'), message('2'));
	await user.click(dismissButtons()[0]);

	expect(previewed()).toEqual(['ada: Message 2']);
});

it('moves focus to the next preview when one is dismissed from the keyboard', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send, onFocusLeave } = renderPreviews();

	send(message('1'), message('2'));
	act(() => dismissButtons()[0].focus());
	await user.keyboard('{Enter}');

	expect(previews()[0]).toHaveFocus();
	expect(onFocusLeave).not.toHaveBeenCalled();
});

it('moves focus to the preview before when the last one is dismissed from the keyboard', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send, onFocusLeave } = renderPreviews();

	send(message('1'), message('2'));
	act(() => dismissButtons()[1].focus());
	await user.keyboard('{Enter}');

	expect(previews()[0]).toHaveFocus();
	expect(onFocusLeave).not.toHaveBeenCalled();
});

// The window can run in a popout, whose document keeps its own focus apart from the opener's.
it('moves focus to the next preview when one is dismissed from the keyboard in a window of its own', async () => {
	const popout = document.body.appendChild(document.createElement('iframe'));
	const popoutDocument = popout.contentDocument as Document;
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime, document: popoutDocument });
	const { send, onFocusLeave } = renderPreviews({ container: popoutDocument.body.appendChild(popoutDocument.createElement('div')) });
	const inPopout = within(popoutDocument.body);

	send(message('1'), message('2'));
	act(() => inPopout.getAllByRole('button', { name: 'Dismiss_message_from_name' })[0].focus());
	await user.keyboard('{Enter}');

	expect(inPopout.getByRole('button', { name: 'ada: Message 2' })).toHaveFocus();
	expect(onFocusLeave).not.toHaveBeenCalled();

	popout.remove();
});

it('hands focus back when the last preview is dismissed from the keyboard', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send, onFocusLeave } = renderPreviews();

	send(message('1'));
	act(() => dismissButtons()[0].focus());
	await user.keyboard('{Enter}');

	expect(onFocusLeave).toHaveBeenCalled();
});

it('opens the message it previews', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send, onOpen } = renderPreviews();

	send(message('1'), message('2'));
	await user.click(previews()[1]);

	expect(onOpen).toHaveBeenCalledWith('2');
});

it('stops listening when it goes away', () => {
	const { unmount, off } = renderPreviews();

	unmount();

	expect(off).toHaveBeenCalled();
});

// Held previews hold back the newer ones, which would otherwise never reach a screen reader.
it('announces a message that is not shown while the previews are held', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'), message('2'), message('3'));
	await user.hover(previews()[0]);
	send(message('4'));

	expect(previewed()).not.toContain('ada: Message 4');
	expect(screen.getByRole('log')).toHaveTextContent('ada: Message 4');
});

it('gives a preview its whole time again once the previews are let go', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send } = renderPreviews();

	send(message('1'));
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS - 1));
	await user.hover(previews()[0]);
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS * 2));
	await user.unhover(previews()[0]);
	act(() => jest.advanceTimersByTime(MESSAGE_PREVIEW_VISIBLE_MS - 1));

	expect(previews()).toHaveLength(1);

	act(() => jest.advanceTimersByTime(1));

	expect(previews()).toHaveLength(0);
});

it('keeps the newest previews when the window changes to fit fewer', () => {
	const { send, relayout } = renderPreviews();

	send(message('1'), message('2'), message('3'));
	relayout(true);

	expect(previewed()).toEqual(['ada: Message 3']);
});

it('waits for the previews to be let go before fitting fewer', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send, relayout } = renderPreviews();

	send(message('1'), message('2'), message('3'));
	await user.hover(previews()[1]);
	relayout(true);

	expect(previewed()).toEqual(['ada: Message 1', 'ada: Message 2', 'ada: Message 3']);

	await user.unhover(previews()[1]);

	expect(previewed()).toEqual(['ada: Message 3']);
});

it('keeps the focus on a preview when the window changes layout', async () => {
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const { send, relayout } = renderPreviews();

	send(message('1'));
	await user.tab();
	const focused = previews()[0];
	relayout(true);

	expect(focused).toHaveFocus();
});
