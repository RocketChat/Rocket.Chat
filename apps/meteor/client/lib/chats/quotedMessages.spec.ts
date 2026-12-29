import { createFakeMessage } from '../../../tests/mocks/data';
import { createQuotedMessagesAPI } from './quotedMessages';

const first = createFakeMessage({ _id: 'first' });
const second = createFakeMessage({ _id: 'second' });

const getIds = (quotedMessages: ReturnType<typeof createQuotedMessagesAPI>) => quotedMessages.get().map(({ _id }) => _id);

it('should keep a message quoted twice only once, as the last one', () => {
	const quotedMessages = createQuotedMessagesAPI(() => 2);

	quotedMessages.add(first);
	quotedMessages.add(second);
	quotedMessages.add(first);

	expect(getIds(quotedMessages)).toEqual(['second', 'first']);
});

it('should dismiss one or all of the quoted messages', () => {
	const quotedMessages = createQuotedMessagesAPI(() => 2);
	quotedMessages.add(first);
	quotedMessages.add(second);

	quotedMessages.dismiss('first');
	expect(getIds(quotedMessages)).toEqual(['second']);

	quotedMessages.dismissAll();
	expect(getIds(quotedMessages)).toEqual([]);
});

it('should limit the quote chain with the limit in effect when the message is quoted', () => {
	let limit = 2;
	const quotedMessages = createQuotedMessagesAPI(() => limit);
	const chain = createFakeMessage({
		_id: 'chain',
		attachments: [
			{
				text: 'quoted',
				message_link: 'http://localhost/quoted',
				attachments: [{ text: 'nested', message_link: 'http://localhost/nested' }],
			},
		],
	} as Parameters<typeof createFakeMessage>[0]);

	quotedMessages.add(chain);
	expect(JSON.stringify(quotedMessages.get())).toContain('quoted');

	limit = 1;
	quotedMessages.add(chain);
	expect(JSON.stringify(quotedMessages.get())).not.toContain('nested');
});

it('should notify its subscribers of every change until they unsubscribe', () => {
	const quotedMessages = createQuotedMessagesAPI(() => 2);
	const callback = jest.fn();
	const unsubscribe = quotedMessages.subscribe(callback);

	quotedMessages.add(first);
	quotedMessages.dismissAll();
	unsubscribe();
	quotedMessages.add(second);

	expect(callback).toHaveBeenCalledTimes(2);
});
