import type { IEditedMessage, IMessage } from '@rocket.chat/core-typings';
import type { StreamControllerRef } from '@rocket.chat/mock-providers';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { DECRYPT_TIMEOUT_MS, isIncomingCallMessage, useNewCallMessages } from './useNewCallMessages';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { e2e } from '../../../lib/e2ee/rocketchat.e2e';

jest.mock('../../../lib/e2ee/rocketchat.e2e', () => ({ e2e: { decryptMessage: jest.fn() } }));

const decryptMessage = jest.mocked(e2e.decryptMessage);

const rid = 'room-id';
const joinedAt = new Date('2026-11-03T10:00:00.000Z');
const afterJoining = new Date('2026-11-03T10:05:00.000Z');
const grace = { _id: 'grace-id', username: 'grace', name: 'Grace Hopper' };

const incoming = (overrides: Partial<IMessage> = {}) => createFakeMessage({ rid, u: grace, ts: afterJoining, msg: 'Hello', ...overrides });

describe('isIncomingCallMessage', () => {
	const scope = { uid: 'john.doe', since: joinedAt };

	it('takes a message someone else sent after the reader joined', () => {
		expect(isIncomingCallMessage(incoming(), scope)).toBe(true);
	});

	it("leaves out the reader's own messages", () => {
		expect(isIncomingCallMessage(incoming({ u: { _id: 'john.doe', username: 'john.doe' } }), scope)).toBe(false);
	});

	// A reaction or a reply to an older message re-sends it whole, and that is not someone talking to the call.
	it('leaves out messages sent before the reader joined', () => {
		expect(isIncomingCallMessage(incoming({ ts: new Date('2026-11-03T09:00:00.000Z') }), scope)).toBe(false);
	});

	it('leaves out edits', () => {
		const edited = createFakeMessage<IEditedMessage>({ ...incoming(), editedAt: afterJoining, editedBy: grace });

		expect(isIncomingCallMessage(edited, scope)).toBe(false);
	});

	it('leaves out system messages', () => {
		expect(isIncomingCallMessage(incoming({ t: 'uj' }), scope)).toBe(false);
	});

	it('leaves out messages from people the reader ignores', () => {
		expect(isIncomingCallMessage(incoming(), { ...scope, ignored: [grace._id] })).toBe(false);
	});

	it('takes encrypted messages', () => {
		expect(isIncomingCallMessage(incoming({ t: 'e2e', e2e: 'pending' }), scope)).toBe(true);
	});

	describe('when the chat is the room', () => {
		it('leaves out thread replies', () => {
			expect(isIncomingCallMessage(incoming({ tmid: 'thread-id' }), scope)).toBe(false);
		});

		it('takes thread replies that were also sent to the room', () => {
			expect(isIncomingCallMessage(incoming({ tmid: 'thread-id', tshow: true }), scope)).toBe(true);
		});
	});

	describe('when the chat is a thread', () => {
		const threadScope = { ...scope, tmid: 'thread-id' };

		it("takes the thread's replies", () => {
			expect(isIncomingCallMessage(incoming({ tmid: 'thread-id' }), threadScope)).toBe(true);
		});

		it('leaves out the rest of the room', () => {
			expect(isIncomingCallMessage(incoming(), threadScope)).toBe(false);
			expect(isIncomingCallMessage(incoming({ tmid: 'other-thread-id' }), threadScope)).toBe(false);
		});
	});
});

describe('useNewCallMessages', () => {
	beforeEach(() => {
		decryptMessage.mockReset();
		decryptMessage.mockImplementation(async (message) => message);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	const render = (joinedAt?: Date) => {
		const streamRef: StreamControllerRef<'room-messages'> = {};

		const { result, rerender } = renderHook(() => useNewCallMessages({ rid, joinedAt }), {
			wrapper: mockAppRoot().withJohnDoe().withStream('room-messages', streamRef).build(),
		});

		const listener = jest.fn();
		const off = result.current(listener);
		const emit = (message: IMessage) => streamRef.controller?.emit(rid, [message]);

		return { result, rerender, listener, off, emit };
	};

	it('hears nothing before the reader has joined', async () => {
		const { listener, emit } = render();

		emit(incoming());
		await Promise.resolve();

		expect(listener).not.toHaveBeenCalled();
	});

	it('keeps the same listener registration across renders', () => {
		const { result, rerender } = render(joinedAt);
		const first = result.current;

		rerender();

		expect(result.current).toBe(first);
	});

	it('hands over who sent a message and a plain-text preview of it', async () => {
		const { listener, emit } = render(joinedAt);

		emit(incoming({ _id: 'message-id', msg: '*Can* everyone see my screen?' }));

		await waitFor(() =>
			expect(listener).toHaveBeenCalledWith({
				_id: 'message-id',
				username: 'grace',
				name: 'Grace Hopper',
				text: 'Can everyone see my screen?',
			}),
		);
	});

	// The stream sends the whole message again on every change to it, such as a link preview arriving.
	it('hands each message over once', async () => {
		const { listener, emit } = render(joinedAt);

		const message = incoming();
		emit(message);
		emit({ ...message, urls: [{ url: 'https://rocket.chat', meta: {} }] });

		await waitFor(() => expect(listener).toHaveBeenCalled());
		expect(listener).toHaveBeenCalledTimes(1);
	});

	// Blocks alone, or an attachment with nothing to name it, would be a preview with a sender and no message.
	it('leaves out a message with no text to show', async () => {
		const { listener, emit } = render(joinedAt);

		emit(incoming({ _id: 'blocks-only', msg: '' }));
		emit(incoming({ _id: 'with-text' }));

		await waitFor(() => expect(listener).toHaveBeenCalledWith(expect.objectContaining({ _id: 'with-text' })));
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('previews an encrypted message this session can decrypt', async () => {
		const { listener, emit } = render(joinedAt);
		decryptMessage.mockImplementation(async (message) => ({ ...message, e2e: 'done', msg: 'Hello in private' }));

		emit(incoming({ t: 'e2e', e2e: 'pending', msg: '' }));

		await waitFor(() => expect(listener).toHaveBeenCalledWith(expect.objectContaining({ text: 'Hello in private' })));
	});

	it('hands over an encrypted message it cannot decrypt with no text', async () => {
		const { listener, emit } = render(joinedAt);

		emit(incoming({ _id: 'message-id', t: 'e2e', e2e: 'pending', msg: '' }));

		await waitFor(() => expect(listener).toHaveBeenCalledWith(expect.objectContaining({ _id: 'message-id', text: undefined })));
	});

	// Decrypting waits for the room to load, with no end if it never does, and every message after it would wait too.
	it('gives up decrypting a message that takes too long, and hands over the ones after it', async () => {
		jest.useFakeTimers();
		const { listener, emit } = render(joinedAt);
		decryptMessage.mockImplementation(() => new Promise(() => undefined));

		emit(incoming({ _id: 'encrypted', t: 'e2e', e2e: 'pending', msg: '' }));
		emit(incoming({ _id: 'plain', msg: 'Hello' }));
		await jest.advanceTimersByTimeAsync(DECRYPT_TIMEOUT_MS);

		await waitFor(() => expect(listener).toHaveBeenCalledTimes(2));
		expect(listener.mock.calls.map(([{ _id, text }]) => [_id, text])).toEqual([
			['encrypted', undefined],
			['plain', 'Hello'],
		]);
	});

	// A plain message right behind a slow-to-decrypt one would otherwise be previewed first.
	it('hands messages over in the order they arrived', async () => {
		const { listener, emit } = render(joinedAt);
		let finishDecrypting: () => void = () => undefined;
		decryptMessage.mockImplementation(
			(message) =>
				new Promise((resolve) => {
					finishDecrypting = () => resolve({ ...message, e2e: 'done', msg: 'Encrypted hello' });
				}),
		);

		emit(incoming({ _id: 'encrypted', t: 'e2e', e2e: 'pending', msg: '' }));
		emit(incoming({ _id: 'plain' }));
		await Promise.resolve();
		finishDecrypting();

		await waitFor(() => expect(listener).toHaveBeenCalledTimes(2));
		expect(listener.mock.calls.map(([{ _id }]) => _id)).toEqual(['encrypted', 'plain']);
	});

	it('decrypts nothing while nobody is listening', async () => {
		const { off, emit } = render(joinedAt);

		off();
		emit(incoming({ t: 'e2e', e2e: 'pending', msg: '' }));
		await Promise.resolve();

		expect(decryptMessage).not.toHaveBeenCalled();
	});

	it('stops handing messages over once the listener is removed', async () => {
		const { listener, off, emit } = render(joinedAt);

		emit(incoming());
		off();
		await Promise.resolve();

		expect(listener).not.toHaveBeenCalled();
	});

	// Opening the chat clears the previews, and a message that was still decrypting then must not come back in the next ones.
	it('hands a message still decrypting to no listener added after the one it arrived for left', async () => {
		const { result, listener, off, emit } = render(joinedAt);
		let finishDecrypting: (() => void) | undefined;
		decryptMessage.mockImplementation(
			(message) =>
				new Promise((resolve) => {
					finishDecrypting = () => resolve({ ...message, e2e: 'done', msg: 'Encrypted hello' });
				}),
		);

		emit(incoming({ _id: 'encrypted', t: 'e2e', e2e: 'pending', msg: '' }));
		await waitFor(() => expect(finishDecrypting).toBeDefined());
		off();
		const nextListener = jest.fn();
		result.current(nextListener);
		finishDecrypting?.();
		emit(incoming({ _id: 'plain' }));

		await waitFor(() => expect(nextListener).toHaveBeenCalledTimes(1));
		expect(nextListener.mock.calls.map(([{ _id }]) => _id)).toEqual(['plain']);
		expect(listener).not.toHaveBeenCalled();
	});
});
